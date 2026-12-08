import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initAccessibleFormValidation } from './utils/formValidation';
import './index.css';

initAccessibleFormValidation();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
