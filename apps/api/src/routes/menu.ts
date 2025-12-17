import { Router } from 'express';
import Product from '../models/Product.js';
const r = Router();


r.get('/', async (_req, res) => {
const items = await Product.find().sort({ category:1, name:1 });
res.json(items);
});


r.post('/', async (req, res) => {
const product = await Product.create(req.body);
res.status(201).json(product);
});


export default r;