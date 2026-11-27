import { useId } from 'react';
import type { SantaEntryKind } from '../../types';

const VISIBLE_CAPACITY = 12;

export default function BehaviorJar({ kind, count }: { kind: SantaEntryKind; count: number }) {
  const id = useId();
  const glassId = `${id}-glass`;
  const stripeId = `${id}-stripes`;
  const coalId = `${id}-coal`;
  const label = kind === 'coal' ? 'Coal' : 'Treats';
  const visibleCount = Math.min(count, VISIBLE_CAPACITY);

  return (
    <figure className={`santa-jar santa-jar-${kind}`}>
      <svg
        viewBox="0 0 170 280"
        role="img"
        aria-label={`${count} ${kind === 'coal' ? 'pieces of coal' : 'candy canes'}; reference line at 10`}
        className="santa-jar-drawing"
      >
        <defs>
          <linearGradient id={glassId} x1="0" x2="1">
            <stop offset="0" stopColor="#e0fff5" stopOpacity=".25" />
            <stop offset=".2" stopColor="#e0fff5" stopOpacity=".04" />
            <stop offset=".8" stopColor="#e0fff5" stopOpacity=".07" />
            <stop offset="1" stopColor="#e0fff5" stopOpacity=".3" />
          </linearGradient>
          <linearGradient id={coalId} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#697784" />
            <stop offset=".5" stopColor="#26313d" />
            <stop offset="1" stopColor="#101923" />
          </linearGradient>
          <pattern id={stripeId} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <rect width="12" height="12" fill="#fff9e9" />
            <rect width="6" height="12" fill="#e33951" />
          </pattern>
        </defs>
        <g aria-hidden="true">
          <ellipse cx="85" cy="266" rx="61" ry="7" fill="#001b16" opacity=".4" />
          <path
            d="M39 37H131V52C131 64 148 66 148 83V240Q148 259 129 259H41Q22 259 22 240V83C22 66 39 64 39 52Z"
            fill={`url(#${glassId})`}
            stroke="#d6fff0"
            strokeOpacity=".7"
            strokeWidth="2.5"
          />
          <rect x="34" y="24" width="102" height="17" rx="6" fill={kind === 'coal' ? '#9a3040' : '#f1cc7d'} stroke="#ffe8b5" strokeWidth="2" />
          <path d="M43 30H127M43 35H127" stroke={kind === 'coal' ? '#e0777e' : '#b5843f'} strokeWidth="2" strokeLinecap="round" />
          <g className="santa-jar-contents">
            {Array.from({ length: visibleCount }, (_, index) => {
              const x = index % 2 === 0 ? 53 : 104;
              const y = 232 - Math.floor(index / 2) * 29;
              return (
                <g key={index} className="santa-jar-piece" transform={`translate(${x} ${y}) rotate(${index % 2 === 0 ? -12 : 12})`}>
                  {kind === 'coal' ? (
                    <>
                      <path d="M-21 7L-24-3L-13-14L3-16L20-7L23 7L10 15L-9 13Z" fill={`url(#${coalId})`} stroke="#9ba8b5" strokeWidth="1.3" />
                      <path d="M-13-9L-4-4L7-10M-4-4L-8 7M-4-4L12 5" fill="none" stroke="#8594a2" strokeOpacity=".6" strokeWidth="1.4" strokeLinecap="round" />
                    </>
                  ) : (
                    <>
                      <path d="M-8 14V-7C-8-22 13-22 13-7" fill="none" stroke="#a51f36" strokeWidth="10" strokeLinecap="round" />
                      <path d="M-8 14V-7C-8-22 13-22 13-7" fill="none" stroke={`url(#${stripeId})`} strokeWidth="7.5" strokeLinecap="round" />
                    </>
                  )}
                </g>
              );
            })}
          </g>
          <path d="M26 101H144" stroke="#ffe29a" strokeWidth="2" strokeDasharray="5 4" />
          <rect x="4" y="91" width="29" height="20" rx="6" fill="#ffe29a" />
          <text x="18.5" y="105" textAnchor="middle" fill="#233a25" fontSize="13" fontWeight="800">10</text>
          <path d="M32 113V231Q32 247 47 247" fill="none" stroke="#eefff9" strokeOpacity=".24" strokeWidth="5" strokeLinecap="round" />
          <path d="M137 119V230" fill="none" stroke="#eefff9" strokeOpacity=".13" strokeWidth="3" strokeLinecap="round" />
        </g>
      </svg>
      <figcaption className="santa-jar-caption">
        <span className="santa-jar-count">{count}</span>
        <span>{label}</span>
        <span className="santa-jar-overflow">{count > VISIBLE_CAPACITY ? `+${count - VISIBLE_CAPACITY} more than shown` : '\u00a0'}</span>
      </figcaption>
    </figure>
  );
}
