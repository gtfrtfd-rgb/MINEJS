export const AIR=0, GRASS=1, DIRT=2, STONE=3, SAND=4, LOG=5, LEAVES=6, WATER=7,
             PLANKS=8, COBBLE=9, GLASS=10, BEDROCK=11, SNOW=12, GRAVEL=13;

export const T = { grass_top:0, grass_side:1, dirt:2, stone:3, sand:4, log_side:5, log_top:6,
  leaves:7, planks:8, cobble:9, glass:10, bedrock:11, snow:12, gravel:13, water:14 };

// tiles: [верх, низ, бок]
const D = (name, tiles, opaque, solid) => ({ name, tiles, opaque, solid });
export const DEFS = [];
DEFS[AIR]     = D('Воздух',     [0,0,0], false, false);
DEFS[GRASS]   = D('Дёрн',       [T.grass_top, T.dirt, T.grass_side], true, true);
DEFS[DIRT]    = D('Земля',      [T.dirt, T.dirt, T.dirt], true, true);
DEFS[STONE]   = D('Камень',     [T.stone, T.stone, T.stone], true, true);
DEFS[SAND]    = D('Песок',      [T.sand, T.sand, T.sand], true, true);
DEFS[LOG]     = D('Ствол дуба', [T.log_top, T.log_top, T.log_side], true, true);
DEFS[LEAVES]  = D('Листва',     [T.leaves, T.leaves, T.leaves], true, true);
DEFS[WATER]   = D('Вода',       [T.water, T.water, T.water], false, false);
DEFS[PLANKS]  = D('Доски',      [T.planks, T.planks, T.planks], true, true);
DEFS[COBBLE]  = D('Булыжник',   [T.cobble, T.cobble, T.cobble], true, true);
DEFS[GLASS]   = D('Стекло',     [T.glass, T.glass, T.glass], false, true);
DEFS[BEDROCK] = D('Бедрок',     [T.bedrock, T.bedrock, T.bedrock], true, true);
DEFS[SNOW]    = D('Снег',       [T.snow, T.snow, T.snow], true, true);
DEFS[GRAVEL]  = D('Гравий',     [T.gravel, T.gravel, T.gravel], true, true);