import './style.css';
import { HalveApp } from './ui/app.ts';

const root = document.getElementById('app');
if (root) {
  new HalveApp(root);
}
