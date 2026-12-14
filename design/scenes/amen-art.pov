// Junglist Machine - artwork for the Amen break (break card, Chop & Groove).
// Sunset set: chrome spheres and a gold torus floating over a mirror sea.
// Render: povray +Idesign/scenes/amen-art.pov +Odesign/renders/amen-art.png +W640 +H480 +A0.3
#version 3.7;
global_settings { assumed_gamma 2.2 max_trace_level 8 }  // 2.2: legacy 90s colour response, no modern gamma lift

camera { location <0, 1.6, -9> look_at <0, 2.2, 0> angle 48 }

// hard point lights only: no area lights, no radiosity
light_source { <-30, 40, -40> color rgb <1.0, 0.92, 0.82> }
light_source { <25, 12, -10> color rgb <0.45, 0.30, 0.40> shadowless }

// sky: lavender -> pink -> orange -> red horizon (DESIGN.md sunset set)
sky_sphere {
  pigment {
    gradient y
    color_map {
      [0.00 color rgb <0.851, 0.267, 0.165>]  // #D9442A horizon
      [0.06 color rgb <0.949, 0.416, 0.227>]  // #F26A3A low
      [0.22 color rgb <0.894, 0.541, 0.627>]  // #E48AA0 mid
      [0.55 color rgb <0.604, 0.549, 0.796>]  // #9A8CCB top
      [1.00 color rgb <0.604, 0.549, 0.796>]
    }
  }
}

// flat sun disc, low on the horizon
disc { <0, 2.6, 80>, <0, 0, -1>, 9
  pigment { color rgb <1.0, 0.60, 0.10> } finish { emission 1 diffuse 0 } no_shadow }

// mirror sea with small procedural ripples
plane { y, 0
  pigment { color rgb <0.85, 0.30, 0.18> }
  normal { ripples 0.25 frequency 6 scale 2 }
  finish { reflection 0.75 specular 0.6 roughness 0.002 diffuse 0.25 }
}

#declare Chrome = texture {
  pigment { color rgb <0.80, 0.80, 0.86> }
  finish { reflection 0.88 specular 1 roughness 0.001 diffuse 0.08 metallic }
}
#declare Gold = texture {
  pigment { color rgb <0.788, 0.710, 0.227> }   // #C9B53A
  finish { reflection 0.6 specular 1 roughness 0.002 diffuse 0.35 metallic brilliance 3 }
}

// floating for no reason
sphere { <0, 2.4, 0>, 1.35 texture { Chrome } }
sphere { <-2.9, 3.6, 1.8>, 0.7 texture { Chrome } }
sphere { <2.7, 1.4, -0.6>, 0.55 texture { Chrome } }
torus { 1.95, 0.12 rotate <72, 38, 0> translate <0, 2.4, 0> texture { Gold } }

// lathed beacon on the right, half-sunk in the sea
lathe { cubic_spline 8,
  <0, -1>, <0.0, 0>, <0.7, 0.2>, <0.4, 1.2>, <0.9, 2.2>, <0.3, 3.0>, <0.0, 3.4>, <0, 4>
  translate <4.2, -0.4, 4> texture { Gold } }

// glass octahedron, left
intersection {
  box { -1, 1 rotate <45, 0, 0> } box { -1, 1 rotate <0, 0, 45> }
  scale 0.45 rotate <20, 30, 0> translate <-3.4, 1.3, -1.2>
  pigment { color rgbf <0.95, 0.95, 1.0, 0.92> }
  finish { reflection 0.15 specular 1 roughness 0.001 }
  interior { ior 1.5 }
}
