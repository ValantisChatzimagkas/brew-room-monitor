"""A recipe's OG, FG, ABV, IBU and colour: pure functions, run on every read.

`points` are gravity points x litres: divided by a volume, then by 1000, they are gravity above 1.
Each constant has its one home here.
"""

import math

from app.models import Fermentable, FermentableType, HopAddition, RecipeContent, RecipeNumbers

_G_PER_LB = 453.59237
_L_PER_US_GAL = 3.785411784

# Palmer, How to Brew ch. 18: 1 lb of sucrose in 1 US gal reads 1.046, i.e. 46 points.
# https://howtobrew.com/section-3/chapter-18
_SUCROSE_POINTS_L_PER_KG = 46 * _L_PER_US_GAL / (_G_PER_LB / 1000)

# The standard formula: https://www.brewersfriend.com/abv-calculator/
_ABV_PCT_PER_GRAVITY = 131.25

# Tinseth, as printed in Palmer, How to Brew ch. 5: https://howtobrew.com/section-1/chapter-5
_TINSETH_BIGNESS_SCALE = 1.65
_TINSETH_BIGNESS_BASE = 0.000125
_TINSETH_TIME_RATE_PER_MIN = 0.04
_TINSETH_TIME_DIVISOR = 4.15

# Morey: https://beersmith.com/blog/2008/04/29/beer-color-understanding-srm-lovibond-and-ebc/
_MOREY_SCALE = 1.4922
_MOREY_EXPONENT = 0.6859


def recipe_numbers(recipe: RecipeContent) -> RecipeNumbers:
    points = sum(_points(f, recipe.brewhouse_efficiency_pct) for f in recipe.fermentable_additions)
    og = 1 + points / recipe.volume_l / 1000
    # Without a boil volume the wort is taken to boil at its final strength.
    boil_gravity = 1 + points / (recipe.boil_volume_l or recipe.volume_l) / 1000
    fg = 1 + (og - 1) * (1 - recipe.yeast.attenuation_pct / 100)
    return RecipeNumbers(
        original_gravity=og,
        final_gravity=fg,
        abv_pct=(og - fg) * _ABV_PCT_PER_GRAVITY,
        ibu=sum(_ibu(hop, boil_gravity, recipe.volume_l) for hop in recipe.hop_additions),
        color_srm=_color_srm(recipe),
    )


def _points(fermentable: Fermentable, efficiency_pct: float) -> float:
    points = fermentable.amount_g / 1000 * fermentable.yield_pct / 100 * _SUCROSE_POINTS_L_PER_KG
    # Only grain is mashed; everything else dissolves in full.
    if fermentable.type == FermentableType.GRAIN:
        return points * efficiency_pct / 100
    return points


def _ibu(hop: HopAddition, boil_gravity: float, volume_l: float) -> float:
    alpha_mg_per_l = hop.amount_g * hop.alpha_acid_pct / 100 * 1000 / volume_l
    bigness = _TINSETH_BIGNESS_SCALE * math.pow(_TINSETH_BIGNESS_BASE, boil_gravity - 1)
    time = (1 - math.exp(-_TINSETH_TIME_RATE_PER_MIN * hop.boil_time_min)) / _TINSETH_TIME_DIVISOR
    return alpha_mg_per_l * bigness * time


def _color_srm(recipe: RecipeContent) -> float:
    malt_color_units = sum(
        f.amount_g / _G_PER_LB * f.color_lovibond for f in recipe.fermentable_additions
    ) / (recipe.volume_l / _L_PER_US_GAL)
    return _MOREY_SCALE * math.pow(malt_color_units, _MOREY_EXPONENT)
