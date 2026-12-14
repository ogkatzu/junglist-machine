// Junglist Machine - empty state "load a break" (Chop & Groove, nothing loaded).
// Alien set: magenta planet in black space, cobalt glass sphere over a checkered plane.
// Render: povray +Idesign/scenes/empty-break.pov +Odesign/renders/empty-break.png +W640 +H480 +A0.3
#version 3.7;
global_settings { assumed_gamma 2.2 max_trace_level 8 }  // 2.2: legacy 90s colour response, no modern gamma lift

camera { location <0, 2.2, -10> look_at <0, 1.8, 0> angle 46 }
light_source { <-20, 30, -25> color rgb 1 }

background { color rgb <0.071, 0.027, 0.102> }  // #12071A

// huge planet, banded
sphere { <6, 9, 60>, 26
  pigment { gradient y turbulence 0.35 scale 6
    color_map {
      [0.0 color rgb <0.290, 0.102, 0.314>]  // #4A1A50
      [0.5 color rgb <0.557, 0.180, 0.439>]  // #8E2E70
      [1.0 color rgb <0.725, 0.282, 0.165>]  // #B9482A
    } }
  finish { diffuse 0.9 ambient 0.05 } no_shadow }

// a few stars
#declare R = seed(42);
#for (I, 0, 60)
  sphere { <rand(R)*160-80, rand(R)*60+10, 120>, 0.12 pigment { color rgb 1 } finish { emission 1 } no_shadow }
#end

// checkered infinite plane, sandstone and terracotta
plane { y, 0
  pigment { checker color rgb <0.804, 0.690, 0.514>, color rgb <0.725, 0.282, 0.165> scale 1.5 }
  finish { reflection 0.12 diffuse 0.8 }
}

// cobalt glass sphere, floating, pure white specular
sphere { <0, 2.2, 0>, 1.4
  pigment { color rgbf <0.122, 0.184, 0.784, 0.7> }   // #1F2FC8
  finish { specular 1 roughness 0.0008 reflection 0.2 }
  interior { ior 1.45 }
}
// wireframe-ish cone: ring stack
#for (I, 0, 6)
  torus { 0.9 - I*0.13, 0.03 translate <-3.2, 0.4 + I*0.42, 1.5>
    pigment { color rgb <0.85, 0.85, 0.9> } finish { reflection 0.6 specular 1 metallic } }
#end
// sandstone column, half sunk
cylinder { <3.4, -1, 2>, <3.4, 2.8, 2>, 0.5
  pigment { color rgb <0.804, 0.690, 0.514> } normal { bumps 0.3 scale 0.2 } }
