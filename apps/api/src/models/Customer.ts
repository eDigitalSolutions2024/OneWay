import { Schema, model } from 'mongoose';


const eventSchema = new Schema({
type: { type: String, required: true }, // p.ej. "visita", "evento_reservado", "cumpleaños"
date: { type: Date, default: Date.now },
notes: String,
meta: Schema.Types.Mixed
}, { _id: false });


const customerSchema = new Schema({
name: { type: String, required: true },
phone: String,
email: String,
tags: [String],
events: [eventSchema]
}, { timestamps: true });


export default model('Customer', customerSchema);