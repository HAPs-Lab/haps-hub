import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import coarseUrl from 'world-atlas/countries-110m.json?url';
import fineUrl from 'world-atlas/countries-50m.json?url';

/** Size of the drawing; the screen scales it. */
export const WIDTH = 960;
export const HEIGHT = 490;

const projection = geoNaturalEarth1().fitExtent([[2, 2], [WIDTH - 2, HEIGHT - 2]], { type: 'Sphere' });

/** Where a place is on the drawing. */
export function project(latitude: number, longitude: number): [number, number] {
  return projection([longitude, latitude])!;
}

export interface Shapes {
  land: string;
  borders: string;
}

export const SPHERE = geoPath(projection)({ type: 'Sphere' })!;

type Atlas = Topology<{ countries: GeometryCollection; land: GeometryCollection }>;

async function load(url: string): Promise<Shapes> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('The map could not be loaded.');
  const atlas = (await response.json()) as Atlas;
  const path = geoPath(projection);
  return {
    land: path(feature(atlas, atlas.objects.land)) ?? '',
    borders: path(mesh(atlas, atlas.objects.countries, (a, b) => a !== b)) ?? '',
  };
}

const loaded: Partial<Record<'coarse' | 'fine', Promise<Shapes>>> = {};

/** Outlines made for a whole-world view, or with small islands for looking closer. Loaded once each. */
export function loadShapes(detail: 'coarse' | 'fine'): Promise<Shapes> {
  return (loaded[detail] ??= load(detail === 'fine' ? fineUrl : coarseUrl).catch((e: unknown) => {
    // Try again next time instead of remembering the failure.
    delete loaded[detail];
    throw e;
  }));
}
