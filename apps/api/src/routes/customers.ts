import { Router } from 'express';
import Customer from '../models/Customer.js';
const r = Router();


r.get('/', async (_req,res)=> res.json(await Customer.find().sort({createdAt:-1}).limit(100)));


r.post('/', async (req,res)=> res.status(201).json(await Customer.create(req.body)));


r.post('/:id/event', async (req,res)=>{
const { type, notes, meta } = req.body;
const c = await Customer.findByIdAndUpdate(req.params.id, { $push: { events: { type, notes, meta, date:new Date() } } }, { new: true });
res.json(c);
});


export default r;