import { LANDMARKS } from './course.js';
import { addIsland, SEA } from './art/island.js';
import { addAtmosphere } from './art/atmosphere.js';
import { addWaymarks } from './art/cloth.js';
import { createAvatar, poseAvatar, disposeAvatar } from './art/novice.js';

export { createAvatar, poseAvatar, disposeAvatar };

export function createWorld(scene) {
  const atmosphere = addAtmosphere(scene, SEA);
  addIsland(scene);
  const cloth = addWaymarks(scene);
  const mentor = createAvatar(scene, { variant: 'mentor' });
  const mentorPose = { ...LANDMARKS.mentor, yaw: -2.53, mode: 'idle' };
  poseAvatar(mentor, mentorPose, 0);
  return {
    update(timeSeconds) {
      atmosphere(timeSeconds);
      cloth(timeSeconds);
      poseAvatar(mentor, mentorPose, timeSeconds);
    },
  };
}
