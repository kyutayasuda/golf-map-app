import { COURSES } from '../data/courses';
import type { Course } from './types';

export { COURSES };

export function getCourse(slug: string): Course | undefined {
  return COURSES.find((c) => c.slug === slug);
}

export function coursePar(c: Course): number {
  return c.holes.reduce((s, h) => s + (h.par ?? 0), 0);
}

export function courseLengthM(c: Course): number {
  return c.holes.reduce((s, h) => s + h.lengthM, 0);
}
