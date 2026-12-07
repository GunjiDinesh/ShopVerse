import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ToastProvider } from './context/Toast';
import { AuthProvider } from './context/Auth';
import { ShopProvider } from './context/Shop';
import './styles.css';
createRoot(document.getElementById('root')).render(
  <React.StrictMode><BrowserRouter><ToastProvider><AuthProvider><ShopProvider><App /></ShopProvider></AuthProvider></ToastProvider></BrowserRouter></React.StrictMode>
);
