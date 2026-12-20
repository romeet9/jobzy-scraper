// The 16 themes (same keys as classic Jobzy, saved in localStorage 'jobzy.theme').
export type ThemeDef = { key: string; label: string; group: 'Classic' | 'Pastel'; className: string; meta: string; swatch: [string, string, string] };
export const THEMES: ThemeDef[] = [
  { key: 'light', label: 'White', group: 'Classic', className: 'cds--white', meta: '#ffffff', swatch: ['#ffffff', '#f4f4f4', '#0f62fe'] },
  { key: 'dark', label: 'Black', group: 'Classic', className: 'cds--g100', meta: '#161616', swatch: ['#161616', '#393939', '#4589ff'] },
  { key: 'sage', label: 'Sage', group: 'Classic', className: 'cds--g100 jz-sage', meta: '#202734', swatch: ['#202734', '#36415A', '#B7D894'] },
  { key: 'blush', label: 'Blush', group: 'Pastel', className: 'cds--white jz-blush', meta: '#FFF1E4', swatch: ['#FFF1E4', '#FFD6DC', '#CB7087'] },
  { key: 'sky', label: 'Sky', group: 'Pastel', className: 'cds--white jz-sky', meta: '#F4F0E2', swatch: ['#F4F0E2', '#A6C8E2', '#F4BAA3'] },
  { key: 'olive', label: 'Olive', group: 'Pastel', className: 'cds--white jz-olive', meta: '#F6F3DD', swatch: ['#D9D28B', '#B2BD7E', '#6A795D'] },
  { key: 'peach', label: 'Peach', group: 'Pastel', className: 'cds--white jz-peach', meta: '#fff9ed', swatch: ['#FFF4DE', '#FFE8C4', '#FFCED8'] },
  { key: 'harbor', label: 'Harbor', group: 'Pastel', className: 'cds--white jz-harbor', meta: '#f8f6f2', swatch: ['#F2EFE7', '#C8DFDB', '#66A3BF'] },
  { key: 'petal', label: 'Petal', group: 'Pastel', className: 'cds--white jz-petal', meta: '#fffafa', swatch: ['#FFF5F5', '#F7D6D0', '#E2B4BD'] },
  { key: 'garden', label: 'Garden', group: 'Pastel', className: 'cds--white jz-garden', meta: '#fffce8', swatch: ['#FFF9D6', '#FFDCDC', '#8EA66B'] },
  { key: 'apricot', label: 'Apricot', group: 'Pastel', className: 'cds--white jz-apricot', meta: '#fffdee', swatch: ['#FFFCE1', '#CFEBFF', '#FFBE91'] },
  { key: 'matcha', label: 'Matcha', group: 'Pastel', className: 'cds--white jz-matcha', meta: '#fefcf8', swatch: ['#FEFAF3', '#F6E2E9', '#84A282'] },
  { key: 'coral', label: 'Coral', group: 'Pastel', className: 'cds--white jz-coral', meta: '#fff4e7', swatch: ['#FFEBD3', '#FFB6A6', '#67A2C5'] },
  { key: 'twilight', label: 'Twilight', group: 'Pastel', className: 'cds--g100 jz-twilight', meta: '#1a1836', swatch: ['#403D88', '#8B639B', '#F8B2B2'] },
  { key: 'lilac', label: 'Lilac', group: 'Pastel', className: 'cds--white jz-lilac', meta: '#fef9e6', swatch: ['#FDF4D2', '#B0CDE6', '#B0CDE6'] },
  { key: 'aqua', label: 'Aqua', group: 'Pastel', className: 'cds--white jz-aqua', meta: '#e3fdfc', swatch: ['#CCFBFA', '#B1E5E6', '#F29191'] },
];
