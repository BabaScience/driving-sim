import * as THREE from 'three'
/** The smallest picture is painted by the processor when the browser cannot use the graphics card. Every pixel then has a price, so all surfaces share one short recipe: picture, sun, sky, fog. Call before anything is painted. */
export function plain() {
  THREE.ShaderLib.standard.fragmentShader = THREE.ShaderLib.physical.fragmentShader = `
#define STANDARD
uniform vec3 diffuse, emissive; uniform float roughness, metalness, opacity; varying vec3 vViewPosition;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphatest_pars_fragment>
#include <emissivemap_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <roughnessmap_pars_fragment>
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity); vec3 totalEmissiveRadiance = emissive;
  #include <map_fragment>
  #include <color_fragment>
  #include <alphatest_fragment>
  vec3 normal = normalize(vNormal);
  #ifdef DOUBLE_SIDED
    if (!gl_FrontFacing) normal = -normal;
  #endif
  #include <emissivemap_fragment>
  vec3 light = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    light += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, .5 + .5 * dot(normal, hemisphereLights[0].direction));
  #endif
  #if NUM_DIR_LIGHTS > 0
    float d = dot(normal, directionalLights[0].direction);
    #ifdef LEAF
      d = .5 + .4 * d;
    #endif
    light += directionalLights[0].color * max(d, 0.);
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight lamp;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_SPOT_LIGHTS; i ++) { getSpotLightInfo(spotLights[i], -vViewPosition, lamp); light += lamp.color * max(dot(normal, lamp.direction), 0.); }
    #pragma unroll_loop_end
  #endif
  vec3 outgoingLight = diffuseColor.rgb * light * RECIPROCAL_PI + totalEmissiveRadiance;
  #include <opaque_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`
}
