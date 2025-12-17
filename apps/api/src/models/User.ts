import { Schema, model } from 'mongoose';


const userSchema = new Schema({
name: { type: String, required: true },
username: { type: String, required: true, unique: true },
passwordHash: { type: String, required: true },
role: { type: String, enum: ['mesero','cajero','cocina','admin'], default: 'mesero' }
}, { timestamps: true });


export default model('User', userSchema);