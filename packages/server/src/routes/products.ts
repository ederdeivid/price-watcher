import { Router } from 'express';
import { db } from '../db';
import { products, priceHistory, purchaseHistory } from '../db/schema';
import { eq, desc } from 'drizzle-orm';
import { fetchProduct, extractProductId } from '../cssdeals/client';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const rows = await db.select().from(products).orderBy(desc(products.createdAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/', async (req, res) => {
  try {
    const { input, averagePrice, discountPercent } = req.body as {
      input: string;
      averagePrice: number;
      discountPercent: number;
    };

    if (!input || !averagePrice) {
      res.status(400).json({ error: 'input e averagePrice são obrigatórios' });
      return;
    }

    const productId = extractProductId(input);

    const existing = await db.select().from(products).where(eq(products.id, productId));
    if (existing.length > 0) {
      res.status(409).json({ error: 'Produto já cadastrado' });
      return;
    }

    const fetched = await fetchProduct(productId);

    await db.insert(products).values({
      id: productId,
      title: fetched.title,
      imageUrl: fetched.imageUrl,
      productUrl: fetched.productUrl,
      averagePrice: Number(averagePrice),
      discountPercent: Number(discountPercent ?? 10),
      currentPrice: fetched.price,
      lowestPriceSeen: fetched.price,
      status: 'watching',
      autoBuyEnabled: true,
    });

    await db.insert(priceHistory).values({
      productId,
      price: fetched.price,
    });

    const [created] = await db.select().from(products).where(eq(products.id, productId));
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, req.params.id));

    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado' });
      return;
    }

    const history = await db
      .select()
      .from(priceHistory)
      .where(eq(priceHistory.productId, req.params.id))
      .orderBy(desc(priceHistory.checkedAt))
      .limit(100);

    const purchases = await db
      .select()
      .from(purchaseHistory)
      .where(eq(purchaseHistory.productId, req.params.id))
      .orderBy(desc(purchaseHistory.purchasedAt));

    res.json({ product, history, purchases });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const { averagePrice, discountPercent, autoBuyEnabled, status } = req.body as {
      averagePrice?: number;
      discountPercent?: number;
      autoBuyEnabled?: boolean;
      status?: 'watching' | 'buying' | 'purchased' | 'paused' | 'error';
    };

    const updates: Partial<typeof products.$inferInsert> = {
      updatedAt: new Date().toISOString(),
    };

    if (averagePrice !== undefined) updates.averagePrice = averagePrice;
    if (discountPercent !== undefined) updates.discountPercent = discountPercent;
    if (autoBuyEnabled !== undefined) updates.autoBuyEnabled = autoBuyEnabled;
    if (status !== undefined) updates.status = status;

    await db.update(products).set(updates).where(eq(products.id, req.params.id));

    const [updated] = await db
      .select()
      .from(products)
      .where(eq(products.id, req.params.id));

    if (!updated) {
      res.status(404).json({ error: 'Produto não encontrado' });
      return;
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await db.delete(products).where(eq(products.id, req.params.id));
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
