/// <reference types="vite/client" />

declare namespace Plotly {
  export interface Data {
    type?: string;
    mode?: string;
    name?: string;
    x?: Array<number | string>;
    y?: Array<number | string>;
    z?: number[][];
    text?: string[] | string[][];
    texttemplate?: string;
    fill?: string;
    fillcolor?: string;
    colorscale?: string | Array<[number, string]>;
    line?: { color?: string; width?: number; dash?: string };
    marker?: { color?: string; size?: number };
    hovertemplate?: string;
  }

  export interface Shape {
    type: string;
    xref?: string;
    yref?: string;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    fillcolor?: string;
    opacity?: number;
    line?: { color?: string; width?: number; dash?: string };
    layer?: string;
  }

  export interface Annotation {
    x: number;
    y: number;
    xref?: string;
    yref?: string;
    text: string;
    showarrow?: boolean;
    font?: { size?: number; color?: string };
    yanchor?: string;
  }

  export interface Axis {
    title?: string | { text: string };
    range?: [number, number];
    dtick?: number;
    rangemode?: string;
    autorange?: boolean | 'reversed';
    gridcolor?: string;
    zerolinecolor?: string;
    linecolor?: string;
  }

  export interface Layout {
    title?: string | { text: string; font?: { size?: number } };
    paper_bgcolor?: string;
    plot_bgcolor?: string;
    font?: { family?: string; size?: number; color?: string };
    margin?: { l?: number; r?: number; t?: number; b?: number };
    height?: number;
    xaxis?: Axis;
    yaxis?: Axis;
    shapes?: Partial<Shape>[];
    annotations?: Partial<Annotation>[];
    hovermode?: string;
    barmode?: string;
    legend?: { orientation?: string; y?: number };
  }

  export interface Config {
    responsive?: boolean;
    displaylogo?: boolean;
    modeBarButtonsToRemove?: string[];
  }
}

declare module 'plotly.js-cartesian-dist-min' {
  const PlotlyLib: {
    react(
      root: HTMLElement,
      data: Plotly.Data[],
      layout?: Partial<Plotly.Layout>,
      config?: Partial<Plotly.Config>,
    ): Promise<HTMLElement>;
    purge(root: HTMLElement): void;
    Plots: { resize(root: HTMLElement): void };
    downloadImage(
      root: HTMLElement,
      opts: { format: 'svg' | 'png' | 'jpeg' | 'webp'; width: number; height: number; filename: string },
    ): Promise<string>;
    toImage(
      root: HTMLElement,
      opts: { format: 'svg' | 'png' | 'jpeg' | 'webp'; width: number; height: number },
    ): Promise<string>;
  };
  export default PlotlyLib;
}
