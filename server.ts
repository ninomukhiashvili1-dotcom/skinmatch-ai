import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import type {
  InputSourceMode,
  Step1ProductResult,
} from './src/types/skincare.ts';
import {
  chatSkincareAssistant,
  extractIngredientsFromImage,
  mapGeminiErrorToGeorgian,
  standardizeAndCompareProducts,
} from './server/gemini.ts';
import { searchOpenBeautyFacts } from './server/openBeautyFacts.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 10 * 1024 * 1024; // ~7.5MB binary

function splitInciText(raw: string): string[] {
  const cleaned = raw
    .replace(/^(ingredients|ინგრედიენტები|შემადგენლობა)\s*[:：-]?\s*/i, '')
    .replace(/\r?\n/g, ' ')
    .trim();

  if (!cleaned) return [];

  const tokens: string[] = [];
  let current = '';
  let depth = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '(' || ch === '[') {
      depth += 1;
      current += ch;
    } else if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if ((ch === ',' || ch === ';') && depth === 0) {
      const trimmed = current.trim().replace(/\.$/, '');
      if (trimmed) tokens.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.trim().replace(/\.$/, '');
  if (tail) tokens.push(tail);

  return tokens.filter((t) => t.length > 0);
}

interface Step1PayloadProduct {
  mode: InputSourceMode;
  customName?: string;
  imageBase64?: string | null;
  imageMimeType?: string | null;
  obfProductName?: string | null;
  obfIngredientsText?: string | null;
}

async function processStep1Product(
  slot: 'A' | 'B',
  input: Step1PayloadProduct
): Promise<Step1ProductResult> {
  const slotLabelKa = slot === 'A' ? 'პროდუქტი 1' : 'პროდუქტი 2';

  if (input.mode === 'image') {
    const mimeType = (input.imageMimeType ?? '').trim().toLowerCase();
    const rawBase64 = (input.imageBase64 ?? '').trim().replace(/^data:image\/[a-z+]+;base64,/i, '');

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return {
        productSlot: slot,
        sourceType: 'image',
        productName: input.customName?.trim() || slotLabelKa,
        rawText: '',
        extractedList: [],
        isReadable: false,
        unreadableReasonKa: `${slotLabelKa}: მხარდაჭერილია მხოლოდ JPEG, PNG ან WebP ფორმატის ფოტო.`,
      };
    }

    if (!rawBase64 || rawBase64.length > MAX_BASE64_LENGTH) {
      return {
        productSlot: slot,
        sourceType: 'image',
        productName: input.customName?.trim() || slotLabelKa,
        rawText: '',
        extractedList: [],
        isReadable: false,
        unreadableReasonKa: `${slotLabelKa}: ფოტო ცარიელია ან ზომა აჭარბებს დაშვებულ ლიმიტს.`,
      };
    }

    const ocr = await extractIngredientsFromImage(rawBase64, mimeType, slotLabelKa);
    if (!ocr.isReadable) {
      return {
        productSlot: slot,
        sourceType: 'image',
        productName: input.customName?.trim() || ocr.detectedProductName || slotLabelKa,
        rawText: ocr.rawText,
        extractedList: [],
        isReadable: false,
        unreadableReasonKa: `${slotLabelKa}: ${ocr.unreadableReasonKa}`,
      };
    }

    return {
      productSlot: slot,
      sourceType: 'image',
      productName: input.customName?.trim() || ocr.detectedProductName || slotLabelKa,
      rawText: ocr.rawText,
      extractedList: ocr.extractedList,
      isReadable: true,
    };
  }

  // Open Beauty Facts source
  const rawIngredients = (input.obfIngredientsText ?? '').trim();
  const parsedList = splitInciText(rawIngredients);
  const productName =
    input.customName?.trim() || input.obfProductName?.trim() || slotLabelKa;

  if (parsedList.length === 0) {
    return {
      productSlot: slot,
      sourceType: 'obf',
      productName,
      rawText: rawIngredients,
      extractedList: [],
      isReadable: false,
      unreadableReasonKa: `${slotLabelKa}: არჩეულ Open Beauty Facts პროდუქტს არ აქვს შევსებული ინგრედიენტების სია. გთხოვთ აირჩიოთ სხვა პროდუქტი ან ატვირთოთ ეტიკეტის ფოტო.`,
    };
  }

  return {
    productSlot: slot,
    sourceType: 'obf',
    productName,
    rawText: rawIngredients,
    extractedList: parsedList,
    isReadable: true,
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/products/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) {
      res.status(400).json({ error: 'გთხოვთ შეიყვანოთ პროდუქტის სახელი ან შტრიხკოდი.' });
      return;
    }
    if (query.length > 120) {
      res.status(400).json({ error: 'საძიებო ტექსტი ძალიან გრძელია.' });
      return;
    }

    try {
      const products = await searchOpenBeautyFacts(query);
      res.json({ products });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Open Beauty Facts ბაზასთან დაკავშირება ვერ მოხერხდა.';
      res.status(502).json({ error: message });
    }
  });

  // Step 1: Vision OCR / OBF ingredient extraction
  app.post('/api/analyze/step1-extract', async (req, res) => {
    try {
      const body = req.body as {
        productA?: Step1PayloadProduct;
        productB?: Step1PayloadProduct;
      };

      if (!body?.productA || !body?.productB) {
        res.status(400).json({ error: 'ორივე პროდუქტის მონაცემები აუცილებელია.' });
        return;
      }

      // Process sequentially so two uploaded images don't fire simultaneous burst Vision OCR calls;
      // Open Beauty Facts products skip Gemini Vision OCR completely.
      const resA = await processStep1Product('A', body.productA);
      const resB = await processStep1Product('B', body.productB);

      if (!resA.isReadable || !resB.isReadable) {
        const errors = [resA, resB]
          .filter((r) => !r.isReadable)
          .map((r) => r.unreadableReasonKa)
          .filter(Boolean);
        res.status(422).json({
          error: errors.join(' '),
          productA: resA,
          productB: resB,
        });
        return;
      }

      res.json({ productA: resA, productB: resB });
    } catch (err) {
      console.error('Step 1 error:', err);
      const mapped = mapGeminiErrorToGeorgian(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code, details: mapped.details });
    }
  });

  // Combined Step 2 & Step 3: INCI Standardization + Comparison & Target Ingredient Analysis in 1 Gemini call
  app.post('/api/analyze/step2-3-analyze', async (req, res) => {
    try {
      const body = req.body as {
        productA?: Step1ProductResult;
        productB?: Step1ProductResult;
        targetIngredient?: string;
      };

      if (
        !body?.productA?.extractedList?.length ||
        !body?.productB?.extractedList?.length
      ) {
        res.status(400).json({ error: 'ინგრედიენტების სიები ვერ მოიძებნა ანალიზისთვის.' });
        return;
      }

      const targetIngredient =
        typeof body.targetIngredient === 'string' ? body.targetIngredient.slice(0, 120) : '';

      const combined = await standardizeAndCompareProducts(
        body.productA,
        body.productB,
        targetIngredient
      );

      res.json({
        analyzedAt: new Date().toISOString(),
        ...combined,
      });
    } catch (err) {
      console.error('Combined Step 2-3 error:', err);
      const mapped = mapGeminiErrorToGeorgian(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code, details: mapped.details });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as {
        systemInstruction?: string;
        contents?: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
      };

      if (
        typeof body?.systemInstruction !== 'string' ||
        !Array.isArray(body?.contents) ||
        body.contents.length === 0
      ) {
        res.status(400).json({ error: 'გთხოვთ შეიყვანოთ შეკითხვა.' });
        return;
      }

      const reply = await chatSkincareAssistant(
        body.systemInstruction.slice(0, 12000),
        body.contents.slice(-12)
      );
      res.json({ reply });
    } catch (err) {
      console.error('Chat error:', err);
      const mapped = mapGeminiErrorToGeorgian(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code, details: mapped.details });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SkinMatch AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SkinMatch AI server:', err);
  process.exit(1);
});
