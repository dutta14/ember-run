import type { Species } from '../../../sim/species';
import { deer } from './deer';
import { owlet } from './owlet';
import { rabbit } from './rabbit';
import type { ActorBuilder } from './types';

/** The one place the Three.js renderer maps a species to its look (architecture: rules tables, no kind switches). */
export const ACTOR_BUILDERS: Readonly<Record<Species, ActorBuilder>> = { rabbit, deer, owlet };

export { CALL_OPEN_S, callPose, lookYaw, parentOwl, RIDE_SEATS, RIDE_STEADY, swoopPose, type CallPose } from './owlet';
export { SpeciesInstances, type ActorMaterials } from './instances';
export { restPose, type ActorBuilder, type LimbPose } from './types';
