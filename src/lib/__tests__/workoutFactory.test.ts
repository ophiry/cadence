import { describe, expect, it } from 'vitest';
import {
  buildSupersetMap,
  createSessionFromRoutine,
  findNextSupersetTarget,
} from '../workoutFactory';
import { DEMO_EXERCISE_TEMPLATES, DEMO_HISTORY, DEMO_ROUTINES } from '../../services/demoData';

describe('workoutFactory & superset flow', () => {
  it('hydrates a session from a Hevy routine with templates and previous sets', () => {
    const routine = DEMO_ROUTINES[0];
    const tplMap = new Map(DEMO_EXERCISE_TEMPLATES.map((t) => [t.id, t]));
    const histMap = new Map(Object.entries(DEMO_HISTORY));

    const session = createSessionFromRoutine(routine, tplMap, histMap);
    expect(session.title).toBe(routine.title);
    expect(session.exercises).toHaveLength(routine.exercises.length);
    expect(session.exercises[0].superset_id).toBe(1);
    expect(session.exercises[1].superset_id).toBe(1);
    expect(session.exercises[0].sets[1].previous?.weight_kg).toBe(87.5);
    expect(session.exercises[0].routinePinnedNotes[0]).toContain('controlled eccentric');
  });

  it('assigns distinct superset labels and finds the next paired set in a superset round', () => {
    const routine = DEMO_ROUTINES[0];
    const session = createSessionFromRoutine(routine, new Map(), new Map());

    const map = buildSupersetMap(session.exercises);
    expect(map.get(1)?.label).toBe('SS A');
    expect(map.get(2)?.label).toBe('SS B');

    // Completing Set 0 of Bench Press (SS 1) should suggest Set 0 of Chest Supported Row (SS 1)
    const nextTarget = findNextSupersetTarget(session.exercises, session.exercises[0].id, 0);
    expect(nextTarget?.exercise.id).toBe(session.exercises[1].id);
    expect(nextTarget?.setIndex).toBe(0);
  });

  it('handles superset_id 0 and sanitizes zeroed unused fields on duration exercises', () => {
    const routine = {
      id: 'r_real',
      title: 'Core Circuit',
      folder_id: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      exercises: [
        {
          index: 0,
          title: 'Plank',
          exercise_template_id: 'C6C9B8A0',
          superset_id: 0,
          rest_seconds: 60,
          notes: null,
          pinned_notes: [],
          sets: [
            {
              index: 0,
              type: 'normal' as const,
              weight_kg: 0,
              reps: null,
              distance_meters: 0,
              duration_seconds: 61,
              custom_metric: null,
            },
          ],
        },
      ],
    };

    const session = createSessionFromRoutine(routine, new Map(), new Map());
    expect(session.exercises[0].exerciseType).toBe('duration');
    expect(session.exercises[0].superset_id).toBe(0);
    expect(session.exercises[0].sets[0].weight_kg).toBeNull();
    expect(session.exercises[0].sets[0].distance_meters).toBeNull();
    expect(session.exercises[0].sets[0].duration_seconds).toBe(61);

    const map = buildSupersetMap(session.exercises);
    expect(map.get(0)?.label).toBe('SS A');
  });
});
