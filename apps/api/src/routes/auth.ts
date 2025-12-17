import { Router } from 'express';
const r = Router();


r.post('/login', async (req,res)=>{
// TODO: validar contra DB; retorna token mock
res.json({ token: 'dev-token', user: { name:'Demo', role:'admin' } });
});


export default r;