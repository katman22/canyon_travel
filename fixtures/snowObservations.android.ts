// Test-only examples; never used by the production station client.
import type { SnowObservations } from '../lib/snowObservations';
export const snowObservationsFixtures: Record<string, SnowObservations> = {
    example: { schema_version: 1, generated_at: '2026-12-26T21:00:00Z', resort: { slug: 'example', name: 'Example' }, stations: [] },
};
