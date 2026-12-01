import { useEffect, useRef, useState } from 'react';
import type { Row, Schema } from './types';
const PALETTE = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#bfef45', '#fabed4', '#9a6324'];

// Принимает numeric[] ("{1,2}" / ["1","2"]), point ({x,y} или "(1,2)") и строку "1, 2"
export function parseLoc(v: any): [number, number] | null {
  if (v == null) return null;
  let a: any = v;
  if (typeof v === 'string') a = v.replace(/[{}()[\]]/g, '').split(/[,\s;]+/).filter(Boolean);
  else if (!Array.isArray(v) && typeof v === 'object' && 'x' in v) a = [v.x, v.y];
  if (Array.isArray(a) && a.length >= 2) {
    const x = Number(a[0]), y = Number(a[1]);
    if (Number.isFinite(x) && Number.isFinite(y)) return [x, y];
  }
  return null;
}

interface Props {
  cities: Row[]; players: Row[]; schema: Schema; selected: string | null;
  onSelect: (key: string) => void;
  onPlace?: (x: number, y: number) => void;   // если задан — клик по карте возвращает точные координаты
}

export default function MapView({ cities, players, schema, selected, onSelect, onPlace }: Props) {
  const ck = schema.tables.cities.key, pk = schema.tables.players.key;
  const percent = schema.coordSystem === 'percent';
  const [size, setSize] = useState({ w: 1000, h: 1000 });
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {          // размер холста = размер картинки, чтобы координаты были в её пикселях
    if (percent) return setSize({ w: 100, h: 100 });
    const img = new Image();
    img.onload = () => setSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = '/map.png';
  }, [percent]);

  const s = size.w / 100;    // масштаб размеров маркеров/подписей
  const color = (owner: string | null) => {
    const i = players.findIndex(p => p[pk] === owner);
    return i < 0 ? '#999' : players[i][schema.playerColorCol] || PALETTE[i % PALETTE.length];
  };
  const placed = cities.map(c => ({ c, loc: parseLoc(c[schema.cityLocationCol]) })).filter(p => p.loc);

  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onPlace || !svgRef.current) return;
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svgRef.current.getScreenCTM()!.inverse());
    if (p.x < 0 || p.y < 0 || p.x > size.w || p.y > size.h) return;
    onPlace(+p.x.toFixed(2), +p.y.toFixed(2));
  };

  return (
    <div className="mapwrap">
      <svg ref={svgRef} className="map" viewBox={`0 0 ${size.w} ${size.h}`} preserveAspectRatio="xMidYMid meet"
        onClick={click} style={onPlace ? { cursor: 'crosshair' } : undefined}>
        <image href="/map.png" x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" />
        {placed.map(({ c, loc }) => (
          <g key={c[ck]} onClick={ev => { ev.stopPropagation(); onSelect(c[ck]); }} style={{ cursor: 'pointer' }}>
            <circle cx={loc![0]} cy={loc![1]} r={(c[ck] === selected ? 1.6 : 1.1) * s} fill={color(c[schema.cityOwnerCol])}
              stroke="#000" strokeWidth={0.25 * s} />
            <text x={loc![0]} y={loc![1] - 1.8 * s} fontSize={1.8 * s} textAnchor="middle" fill="#fff"
              stroke="#000" strokeWidth={0.1 * s} paintOrder="stroke">{c[ck]}</text>
          </g>
        ))}
      </svg>
      {placed.length < cities.length && (
        <div className="hint nopos">
          Без позиции ({schema.cityLocationCol}):
          {cities.filter(c => !parseLoc(c[schema.cityLocationCol])).map(c => (
            <a key={c[ck]} href="#" onClick={ev => { ev.preventDefault(); onSelect(c[ck]); }}> {c[ck]}</a>
          ))}
        </div>
      )}
    </div>
  );
}
