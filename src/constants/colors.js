export const COLOR_OPTIONS = [
  '#FF5733', '#FFC300', '#28B463', '#00BFFF', '#AF7AC5', '#F39C12', '#2ECC71', '#E74C3C',
  '#00C37D', '#B400FF', '#2F93F6', '#FF690D', '#9400D3', '#1F618D', '#FF4500', '#B7950B',
  '#6E2C00', '#4B0082', '#0E6655', '#800000', '#00FF00', '#F7DC6F', '#0000FF', '#0000CD',
  '#C0392B', '#008000', '#2980B9', '#F1C40F', '#C71585', '#D8BFD8', '#FFD700', '#FF0000',
  '#E67E22', '#95A5A6', '#FF1493', '#DC143C', '#FF00FF', '#ffffff', '#8B0000', '#7CFC00',
  '#483D8B', '#B0C4DE', '#006400',
];

export const darkenColor = (color) => {
  const bColor = color || '#222';
  if (!bColor.startsWith('#') || bColor.length !== 7) return bColor;
  const num = parseInt(bColor.slice(1), 16);
  const r = Math.max(0, ((num >> 16) & 255) - 60);
  const g = Math.max(0, ((num >> 8) & 255) - 60);
  const b = Math.max(0, (num & 255) - 60);
  return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
};