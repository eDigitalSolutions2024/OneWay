'use client';
import MesaForm from '../../../ui/MesaForm';


export default function AdminMesasPage() {
  return (
    <div className="p-6 max-w-md mx-auto">
      <h1 className="text-2xl font-bold mb-4">Agregar nueva mesa</h1>
      <MesaForm />
    </div>
  );
}
