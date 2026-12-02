import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-cartesian-dist-min';

export interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  config?: Partial<Plotly.Config>;
  darkMode?: boolean;
  height?: number;
  className?: string;
  plotRef?: React.MutableRefObject<HTMLDivElement | null>;
}

export const PlotlyChart: React.FC<PlotlyChartProps> = ({
  data,
  layout,
  config,
  darkMode = false,
  height = 420,
  className = '',
  plotRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (plotRef) plotRef.current = el;

    const fg = darkMode ? '#e2e8f0' : '#0f172a';
    const grid = darkMode ? '#1e293b' : '#e2e8f0';
    const bg = darkMode ? '#0f172a' : '#ffffff';

    const mergedLayout: Partial<Plotly.Layout> = {
      paper_bgcolor: bg,
      plot_bgcolor: bg,
      font: { family: 'Inter, system-ui, sans-serif', size: 12, color: fg },
      margin: { l: 56, r: 24, t: 36, b: 48 },
      height,
      ...layout,
      xaxis: {
        gridcolor: grid,
        zerolinecolor: grid,
        linecolor: grid,
        ...layout?.xaxis,
      },
      yaxis: {
        gridcolor: grid,
        zerolinecolor: grid,
        linecolor: grid,
        ...layout?.yaxis,
      },
    };

    const mergedConfig: Partial<Plotly.Config> = {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
      ...config,
    };

    Plotly.react(el, data, mergedLayout, mergedConfig);

    const onResize = () => {
      if (containerRef.current) {
        Plotly.Plots.resize(containerRef.current);
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [data, layout, config, darkMode, height, plotRef]);

  useEffect(() => {
    const el = containerRef.current;
    return () => {
      if (el) {
        try {
          Plotly.purge(el);
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  return <div ref={containerRef} className={`w-full ${className}`} />;
};

export async function downloadPlotlyImage(
  el: HTMLDivElement | null,
  format: 'svg' | 'png',
  filename: string,
): Promise<void> {
  if (!el) return;
  await Plotly.downloadImage(el, {
    format,
    width: 1280,
    height: 680,
    filename,
  });
}

export async function exportPlotlyPdfPrint(
  el: HTMLDivElement | null,
  title: string,
): Promise<void> {
  if (!el) return;
  const dataUrl = await Plotly.toImage(el, { format: 'svg', width: 1200, height: 640 });
  const win = window.open('', '_blank', 'width=1024,height=720');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><title>${title}</title>
    <style>body{font-family:sans-serif;margin:24px;}img{max-width:100%;height:auto;border:1px solid #cbd5e1;}</style>
    </head><body><h2>${title}</h2><p style="font-size:12px;color:#475569;">SpectraLab Export (Research Use Only)</p>
    <img src="${dataUrl}" /><script>window.onload=()=>window.print();</script></body></html>`);
  win.document.close();
}
