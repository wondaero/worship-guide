import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RootShell } from './RootShell';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootShell />
  </StrictMode>,
);
