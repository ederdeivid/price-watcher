import { db } from '../db';
import { products, priceHistory, notifications, settings } from '../db/schema';
import { eq, and, isNull, inArray } from 'drizzle-orm';
import { fetchProduct } from '../cssdeals/client';
import { sseHub } from '../sse/hub';
import { buyerQueue } from '../buyer';

let pollingTimer: ReturnType<typeof setTimeout> | null = null;
let isRunning = false;

export async function startPolling() {
  await runCycle();
  scheduleNext();
}

export function stopPolling() {
  if (pollingTimer) {
    clearTimeout(pollingTimer);
    pollingTimer = null;
  }
}

// Interrompe o ciclo agendado e inicia um novo imediatamente (ex: troca de modo normal/promoção)
export async function restartPollingNow() {
  stopPolling();
  await runCycle();
  scheduleNext();
}

async function getIntervalMs(): Promise<number> {
  const [s] = await db.select().from(settings).limit(1);
  if (!s) return 1800000;
  return s.promoModeEnabled ? s.pollingIntervalPromoMs : s.pollingIntervalNormalMs;
}

async function runCycle() {
  if (isRunning) return;
  isRunning = true;
  sseHub.sendPollingStatus('searching');

  try {
    const watchingProducts = await db
      .select()
      .from(products)
      .where(inArray(products.status, ['watching', 'buying']));

    for (const product of watchingProducts) {
      try {
        const fetched = await fetchProduct(product.id);
        const now = new Date().toISOString();

        await db.insert(priceHistory).values({
          productId: product.id,
          price: fetched.price,
          checkedAt: now,
        });

        const newLowest =
          product.lowestPriceSeen == null || fetched.price < product.lowestPriceSeen
            ? fetched.price
            : product.lowestPriceSeen;

        await db
          .update(products)
          .set({
            currentPrice: fetched.price,
            lowestPriceSeen: newLowest,
            updatedAt: now,
          })
          .where(eq(products.id, product.id));

        const threshold = product.averagePrice * (1 - product.discountPercent / 100);
        const triggered = fetched.price <= threshold;

        if (triggered && product.autoBuyEnabled && product.status === 'watching') {
          await db.insert(notifications).values({
            productId: product.id,
            type: 'good_price',
            price: fetched.price,
            message: `Preço ótimo: ¥${fetched.price} (desconto de ${product.discountPercent}% do valor médio ¥${product.averagePrice})`,
            createdAt: now,
          });

          sseHub.sendNotification({
            productId: product.id,
            type: 'good_price',
            price: fetched.price,
            title: product.title,
            message: `Preço ótimo encontrado: ¥${fetched.price}`,
          });

          await buyerQueue.enqueue(product.id, fetched.price);
        }
      } catch (err) {
        console.error(`[polling] Erro ao checar produto ${product.id}:`, err);
      }
    }
  } finally {
    isRunning = false;
    sseHub.sendPollingStatus('idle');
  }
}

function scheduleNext() {
  getIntervalMs().then((ms) => {
    pollingTimer = setTimeout(async () => {
      await runCycle();
      scheduleNext();
    }, ms);
  });
}

export async function runImmediateForNewProducts() {
  const prods = await db.select().from(products).where(eq(products.status, 'watching'));

  for (const product of prods) {
    const [lastHistory] = await db
      .select()
      .from(priceHistory)
      .where(eq(priceHistory.productId, product.id))
      .limit(1);

    if (!lastHistory) {
      try {
        const fetched = await fetchProduct(product.id);
        const now = new Date().toISOString();

        await db.insert(priceHistory).values({
          productId: product.id,
          price: fetched.price,
          checkedAt: now,
        });

        await db
          .update(products)
          .set({
            currentPrice: fetched.price,
            lowestPriceSeen: fetched.price,
            updatedAt: now,
          })
          .where(eq(products.id, product.id));
      } catch (err) {
        console.error(`[polling] Erro na coleta inicial de ${product.id}:`, err);
      }
    }
  }
}
