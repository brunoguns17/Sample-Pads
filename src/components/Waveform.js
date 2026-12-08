import React, { useEffect, useState } from 'react';
import Svg, { Rect } from 'react-native-svg';
import { cachedWaveform, loadWaveform, barHeights } from '../services/waveform';

/**
 * Forma de onda do sample no pad (estilo BandLab): barras arredondadas espelhadas no centro.
 * Enquanto calcula (primeira vez de cada arquivo) mostra uma linha fina no meio.
 */
const Waveform = React.memo(({ uri, width, height, color = '#fff' }) => {
  const [peaks, setPeaks] = useState(() => cachedWaveform(uri) || null);

  useEffect(() => {
    let alive = true;
    const known = cachedWaveform(uri);
    setPeaks(known || null);
    if (!known) loadWaveform(uri).then((p) => { if (alive) setPeaks(p); });
    return () => { alive = false; };
  }, [uri]);

  // Barras de ~2,5 dp com espaço entre elas (uma a cada ~4,5 dp)
  const bars = barHeights(peaks, Math.max(10, Math.floor(width / 4.5)));
  const count = bars.length || 1;
  const slot = width / count;
  const barWidth = Math.max(1.5, slot * 0.55);
  const minBar = Math.max(2, height * 0.06);

  return (
    <Svg width={width} height={height}>
      {bars.length === 0
        ? <Rect x={0} y={height / 2 - 0.75} width={width} height={1.5} rx={0.75} fill={color} opacity={0.5} />
        : bars.map((b, i) => {
            const h = Math.max(minBar, b * height);
            return (
              <Rect
                key={i}
                x={i * slot + (slot - barWidth) / 2}
                y={(height - h) / 2}
                width={barWidth}
                height={h}
                rx={barWidth / 2}
                fill={color}
                opacity={0.92}
              />
            );
          })}
    </Svg>
  );
});

export default Waveform;
