import { renderPage } from '@/app';
import { createPopup } from '@/pages/popup';

void createPopup().then(renderPage);
