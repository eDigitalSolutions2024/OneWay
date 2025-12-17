import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './ui/App.tsx';
import CustomerDisplay from './pages/CustomerDisplay'
import './styles.css';

const path = window.location.pathname
const Root = path.startsWith('/dashboard_cliente') ? <CustomerDisplay/> : <App/>

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
