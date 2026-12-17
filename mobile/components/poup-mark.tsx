import { SvgXml } from 'react-native-svg';

// Símbolo do app (carrinho + moeda), sem fundo e sem wordmark, na versão da
// "Marca e movimento" 1a: alça contínua, moeda assentada no cesto, sem a faísca.
// `xml` é assets/poup-mark.svg literal — o Metro deste repo não tem loader de
// SVG, então ele fica inline. O arquivo é um quadrado de 100 unidades com margem;
// VIEW_BOX corta nos limites do desenho (medidos num raster do arquivo, ±1 un.).
const VIEW_BOX = { x: 4, y: 8, width: 93, height: 85 };

const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><g transform="translate(-1.65 -1.90) scale(1.0227)"><path d="M9.5,14 L24.5,14.8 L37,62 M37,62 L91.5,57 M37,62 C31,63.3 29.6,66.4 29.9,68.6 C30.3,71.2 32.6,72.6 35.2,72.6 L90.5,72.6" fill="none" stroke="#0E7F6F" stroke-width="6.0" stroke-linecap="round" stroke-linejoin="round"/><circle cx="42.5" cy="83" r="4.5" fill="none" stroke="#0E7F6F" stroke-width="6.0"/><circle cx="80.5" cy="83" r="4.5" fill="none" stroke="#0E7F6F" stroke-width="6.0"/><g transform="translate(35.00 15.50) scale(0.4000)"><g transform="rotate(12 50 50)"><ellipse cx="57" cy="50" rx="36" ry="47" fill="#F0B020" stroke="#B4730A" stroke-width="3.2"/><path d="M71.1,14.0 L80.1,14.0" stroke="#B4730A" stroke-width="2.4" stroke-linecap="round"/><path d="M80.6,30.1 L89.6,30.1" stroke="#B4730A" stroke-width="2.4" stroke-linecap="round"/><path d="M84.0,50.0 L93.0,50.0" stroke="#B4730A" stroke-width="2.4" stroke-linecap="round"/><path d="M80.6,69.9 L89.6,69.9" stroke="#B4730A" stroke-width="2.4" stroke-linecap="round"/><path d="M71.1,86.0 L80.1,86.0" stroke="#B4730A" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="48" cy="50" rx="36" ry="47" fill="#F0B020" stroke="#B4730A" stroke-width="3.2"/><ellipse cx="48" cy="50" rx="28.5" ry="38" fill="none" stroke="#B4730A" stroke-width="2.2"/><path d="M27,36 A23,32 0 0 1 40,17" fill="none" stroke="#F3CF4A" stroke-width="4.5" stroke-linecap="round"/><g transform="translate(48 50) scale(2.15)"><path d="M5.6,-5.4 C4.6,-7.6 2.4,-8.4 0,-8.4 C-3.4,-8.4 -5.8,-6.7 -5.8,-4.1 C-5.8,-1 -2.7,-0.2 0,0.4 C2.9,1 6,1.8 6,4.7 C6,7.3 3.4,8.8 0,8.8 C-2.7,8.8 -5,7.8 -6,5.5 M0,-12 V-8.4 M0,8.8 V12.4" fill="none" stroke="#B4730A" stroke-width="6.0" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.6,-5.4 C4.6,-7.6 2.4,-8.4 0,-8.4 C-3.4,-8.4 -5.8,-6.7 -5.8,-4.1 C-5.8,-1 -2.7,-0.2 0,0.4 C2.9,1 6,1.8 6,4.7 C6,7.3 3.4,8.8 0,8.8 C-2.7,8.8 -5,7.8 -6,5.5 M0,-12 V-8.4 M0,8.8 V12.4" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></g></g></g></g></svg>`;

interface PoupMarkProps {
  width?: number;
}

export function PoupMark({ width = 200 }: PoupMarkProps) {
  const height = Math.round((width * VIEW_BOX.height) / VIEW_BOX.width);
  return (
    <SvgXml
      xml={xml}
      width={width}
      height={height}
      viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.width} ${VIEW_BOX.height}`}
      accessibilityLabel="Poup"
    />
  );
}
