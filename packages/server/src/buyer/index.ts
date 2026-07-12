import puppeteer, { Browser, Page } from 'puppeteer';
import path from 'path';
import { db } from '../db';
import { products, purchaseHistory, notifications } from '../db/schema';
import { eq } from 'drizzle-orm';
import { sseHub } from '../sse/hub';
import { performCheckout, detectPurchaseResult, InsufficientStockError } from './checkout-steps';

const USER_DATA_DIR = path.resolve(process.cwd(), '../../browser-profile');
const CSSBUY_HOME = 'https://www.cssbuy.com';

let browser: Browser | null = null;
let page: Page | null = null;
let browserReady = false;

export async function launchBrowser(): Promise<void> {
  if (browser) return;

  browser = await puppeteer.launch({
    headless: false,
    userDataDir: USER_DATA_DIR,
    executablePath: '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const pages = await browser.pages();
  page = pages[0] ?? (await browser.newPage());
  browserReady = true;
  console.log('[buyer] Browser iniciado com perfil persistente em:', USER_DATA_DIR);
}

async function ensureLoggedIn(): Promise<boolean> {
  if (!browser || !page) return false;

  try {
    await page.goto(`${CSSBUY_HOME}/member/userinfo`, {
      waitUntil: 'networkidle2',
      timeout: 15000,
    });

    const currentUrl = page.url();
    if (currentUrl.includes('login') || currentUrl.includes('signin')) {
      console.log('[buyer] Sessão expirada — aguardando login manual do usuário');
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function markError(productId: string, price: number, message: string, title: string): Promise<void> {
  const now = new Date().toISOString();

  await db.update(products).set({
    status: 'error',
    updatedAt: now,
  }).where(eq(products.id, productId));

  await db.insert(purchaseHistory).values({
    productId,
    pricePaid: price,
    purchasedAt: now,
    status: 'failed',
    notes: message,
  });

  await db.insert(notifications).values({
    productId,
    type: 'purchase_failed',
    price,
    message: `Falha na compra: ${message}`,
    createdAt: now,
  });

  sseHub.sendNotification({
    productId,
    type: 'purchase_failed',
    price,
    title,
    message: `Falha na compra: ${message}`,
  });
}

async function executePurchase(productId: string, price: number): Promise<void> {
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) {
    console.error(`[buyer] Produto não encontrado: ${productId}`);
    return;
  }

  const loggedIn = await ensureLoggedIn();
  if (!loggedIn) {
    await markError(productId, price, 'Sessão expirada no cssbuy — faça login manualmente', product.title);
    return;
  }

  const now = new Date().toISOString();

  try {
    await performCheckout(page!, productId);
    const result = await detectPurchaseResult(page!);

    if (result.success) {
      await db.update(products).set({
        status: 'purchased',
        autoBuyEnabled: false,
        purchasedAt: now,
        purchasedPrice: price,
        updatedAt: now,
      }).where(eq(products.id, productId));

      await db.insert(purchaseHistory).values({
        productId,
        pricePaid: price,
        purchasedAt: now,
        status: 'success',
        notes: result.message,
      });

      await db.insert(notifications).values({
        productId,
        type: 'purchase_success',
        price,
        message: `Comprado por ¥${price}: ${result.message}`,
        createdAt: now,
      });

      sseHub.sendNotification({
        productId,
        type: 'purchase_success',
        price,
        title: product.title,
        message: `Comprado por ¥${price}`,
      });
    } else {
      await markError(productId, price, result.message, product.title);
    }
  } catch (err) {
    const msg = err instanceof InsufficientStockError
      ? err.message
      : `Erro inesperado: ${String(err)}`;
    await markError(productId, price, msg, product.title);
    console.error('[buyer] Erro durante compra:', err);
  }
}

class BuyerQueue {
  private queue: Array<{ productId: string; price: number }> = [];
  private processing = false;

  async enqueue(productId: string, price: number): Promise<void> {
    // Mark as buying immediately to prevent duplicate enqueue from polling
    await db.update(products)
      .set({ status: 'buying', updatedAt: new Date().toISOString() })
      .where(eq(products.id, productId));

    this.queue.push({ productId, price });
    console.log(`[buyer] Enfileirado: ${productId} @ ¥${price}`);
    this.process();
  }

  private async process() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const item = this.queue.shift()!;
      try {
        await executePurchase(item.productId, item.price);
      } catch (err) {
        console.error('[buyer] Erro na fila:', err);
      }
    }

    this.processing = false;
  }
}

export const buyerQueue = new BuyerQueue();
export { browserReady };
