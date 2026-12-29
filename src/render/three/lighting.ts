import { Color, DirectionalLight, HemisphereLight, PointLight, Vector3, type WebGLRenderer } from 'three';
import { PINE_PRESENTATION } from '../../biomes/pine/presentation';
import { FIRE_ART } from '../../config/look/fire';
import { SKY_ART } from '../../config/look/sky';
import { RENDER3D } from '../../config/look/camera';
import { atmosphere, lerp3, type Atmosphere } from '../shared/palette';
import { l3 } from './colorMath';
import type { Frame } from './frame';
import type { FogUniforms } from './materials';
import type { RidgeLight } from './ridges';
import type { Scenery } from './scenery';
import { aerialAt, hazeW } from './skyAnchor';
import { LIGHTING_3D } from '../../config/look/three/scene';
import { PALETTE } from '../../config/look/palette';

const SUN_V = new Vector3();
let sunKey: readonly number[] = [];
/**
 * M4.94 side light: SKY_ART.SUN.dir normalised, in one shared vector re-set in place when the config changes
 * (decision 28), so holders of the reference (shadows, tree blobs, ridge light) follow a live edit.
 */
export function sunDir(): Vector3 {
  const d = SKY_ART.SUN.dir;
  if (d[0] !== sunKey[0] || d[1] !== sunKey[1] || d[2] !== sunKey[2]) {
    sunKey = [d[0], d[1], d[2]];
    SUN_V.set(d[0], d[1], d[2]).normalize();
  }
  return SUN_V;
}
const MAX_LIGHTS = 6;
/**
 * Lambert indirect light is divided by π in three's physical light units; scale the
 * spec's hemisphere/sun values so a lit face lands on its M1 hex at n = 0 (calibration rule).
 */
export const HEMI_CAL = Math.PI * 0.62;

const SMOKE_FOG = new Color();

/**
 * Biome lighting: hemisphere, sun, the fire point-light pool, fog, sky colours, exposure, water light and the ridge
 * light, all driven by nearness `n` from ART (§A.2). The main view and the inset each apply their own `n`.
 */
export class SceneLighting {
  readonly hemi = new HemisphereLight(0xffffff, 0x000000, 1);
  readonly sun = new DirectionalLight(0xffffff, 1);
  /** Fire lights (FireView places them). */
  readonly lights: PointLight[] = [];
  readonly ridgeLight: RidgeLight = { sunDir: sunDir(), sunCol: new Color(), hemiSky: new Color(), hemiGround: new Color(), fogCol: new Color(), inscat: new Color() };
  private readonly insetAtm: Atmosphere = atmosphere(0, PINE_PRESENTATION.ATMOS);

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly fog: FogUniforms,
  ) {
    for (let i = 0; i < MAX_LIGHTS; i++) this.lights.push(new PointLight(0xff8a3d, 0, RENDER3D.LIGHT_DISTANCE, 2));
  }

  /** M1 palette for this frame into linear-space Colors (setHex converts from sRGB); the fog follows the fox. */
  writeColors(f: Frame, foxX: number): void {
    this.fog.uFoxX.value = foxX;
    const a = f.atm;
    const c = f.colors;
    c.haze.setHex(a.haze);
    c.skyHorizon.setHex(a.skyHorizon);
    // Darker, cooler crowns near the fire so point-light pools (not a global tint) carry the orange.
    const fo = f.look.ATMOS.foliage;
    c.foliage.setHex(lerp3(fo[0], fo[1], fo[2], a.n));
    c.trunk.setHex(a.trunk);
    c.shrub.setHex(a.shrub);
    c.grass.setHex(a.grass);
    c.groundBody.setHex(a.groundBody);
    this.gl.setClearColor(c.groundBody, 1); // M96-8: any uncovered frame bottom is ground, not teal.
    c.water.setHex(a.water);
  }

  /** Fog, sky, hemisphere, sun and exposure for nearness `n` (main view or inset-local), from the frame's biome look (§A.2). */
  apply(n: number, main: boolean, f: Frame, s: Scenery): void {
    const a = main ? f.atm : atmosphere(n, f.look.ATMOS, this.insetAtm);
    const fog = this.fog;
    const sky = s.sky;
    const F = f.look.FOG;
    const S = f.look.SKY;
    const L = f.look.LIGHT;
    fog.uFogK.value = l3(F.k[0], F.k[1], F.k[2], n);
    fog.uFogMax.value = l3(F.max[0], F.max[1], F.max[2], n);
    fog.uFogH0.value = l3(F.h0[0], F.h0[1], F.h0[2], n);
    const nw = hazeW(n);
    fog.uFogColor.value.setHex(lerp3(F.color[0], F.color[1], F.color[2], nw));
    // M4 A11 smoke veil (design spec §6): denser, smoke-tinted fog ahead of the fox. Main view only.
    const sm = main ? f.weather.smoke : 0;
    fog.uSmoke.value = sm;
    fog.uFogK.value += 0.012 * sm;
    // ── M4.5 W13: calm haze goes blue-grey (the mid forest washed to beige); beige returns with smoke. ──
    sky.top.setHex(lerp3(S.top[0], S.top[1], S.top[2], n));
    sky.mid.setHex(lerp3(S.mid[0], S.mid[1], S.mid[2], n));
    sky.horizon.setHex(lerp3(S.horizon[0], S.horizon[1], S.horizon[2], n));
    // M4.94 fix: the ridge haze target follows the live sky, so ridges never read paler than a plum fire sky.
    aerialAt(1, sky.top, sky.mid, sky.horizon, s.ridges.aerial);
    {
      const H = f.look.HAZE;
      const calm = Math.max(0, 1 - 2 * nw) * (1 - Math.min(1, Math.max(0, (sm - H.smokeKeep) / 0.15)));
      if (calm > 0) fog.uFogColor.value.lerp(SMOKE_FOG.setHex(H.calm), H.k * calm);
      // ── M4.94 W13: then toward the sky's aerial colour (smoke still wins below). ──
      if (calm > 0) fog.uFogColor.value.lerp(s.ridges.aerial, SKY_ART.SKY_ANCHOR.fogToHorizon * calm);
    }
    if (sm > 0) fog.uFogColor.value.lerp(SMOKE_FOG.setHex(FIRE_ART.SMOKE.top[1]), 0.35 * sm); // M4.5 T-fix3 P0-1 (was 0.55)
    sky.sunColor.setHex(lerp3(S.sunDisc[0], S.sunDisc[1], S.sunDisc[2], n));
    sky.haloColor.setHex(lerp3(S.haloCol[0], S.haloCol[1], S.haloCol[2], n));
    sky.cloudLit.setHex(lerp3(S.cloudLit[0], S.cloudLit[1], S.cloudLit[2], n));
    sky.cloudShade.setHex(lerp3(S.cloudShade[0], S.cloudShade[1], S.cloudShade[2], n));
    const su = sky.skyU;
    su.uHaloA.value = l3(S.haloA[0], S.haloA[1], S.haloA[2], n);
    su.uCloudA.value = l3(S.cloudA[0], S.cloudA[1], S.cloudA[2], n);
    su.uClouds.value = f.art.clouds;
    sky.setCloudX(f.camX, f.time, f.weather.windVis, f.flags.reducedMotion);
    sky.haze.setHex(a.haze);
    sky.edge.setHex(PALETTE.FIXED.frontGlow);
    const { hemi, sun } = this;
    hemi.color.setHex(lerp3(L.hemiSky[0], L.hemiSky[1], L.hemiSky[2], n));
    hemi.groundColor.setHex(lerp3(L.hemiGround[0], L.hemiGround[1], L.hemiGround[2], n));
    hemi.intensity = l3(L.hemiI[0], L.hemiI[1], L.hemiI[2], n) * HEMI_CAL;
    sun.color.setHex(lerp3(L.sun[0], L.sun[1], L.sun[2], n));
    const sunI = l3(L.sunI[0], L.sunI[1], L.sunI[2], n);
    sun.intensity = sunI * LIGHTING_3D.SUN_CAL;
    sun.position.copy(sunDir()).multiplyScalar(100).add(sun.target.position);
    this.gl.toneMappingExposure = l3(L.exposure[0], L.exposure[1], L.exposure[2], n);
    s.terrain.waterU.uLight.value = l3(1, 0.8, 0.62, n);
    s.terrain.waterU.uRefl.value.copy(sky.mid).lerp(sky.top, 0.35);
    // Ridge lighting (unfogged ShaderMaterial, same radiance as the Lambert scene).
    const rl = this.ridgeLight;
    rl.sunCol.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    rl.hemiSky.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
    rl.hemiGround.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI);
    rl.fogCol.copy(fog.uFogColor.value);
    rl.inscat.copy(sun.color).multiplyScalar(l3(F.inscatter[0], F.inscatter[1], F.inscatter[2], n) * 0.25);
    s.forest.shared.uSunK.value = sunI / SKY_ART.SUN.treeSunRef;
  }

  dispose(): void {
    for (const l of this.lights) l.dispose();
    this.hemi.dispose();
    this.sun.dispose();
  }
}
