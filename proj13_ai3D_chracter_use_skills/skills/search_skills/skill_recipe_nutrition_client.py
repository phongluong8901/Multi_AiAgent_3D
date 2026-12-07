"""Cooking Recipes (TheMealDB) and Food Nutrition Facts (OpenFoodFacts) Client."""

from __future__ import annotations

from typing import Any, Dict, List
from urllib.parse import quote_plus

import httpx


class RecipeNutritionClient:
    """Search cooking recipes via TheMealDB and food nutrition facts via OpenFoodFacts."""

    def __init__(self) -> None:
        self.headers = {
            "User-Agent": "DuckAiRecipeNutrition/1.0 (contact@local.dev)",
            "Accept": "application/json",
        }

    def _get_json(self, url: str) -> Dict[str, Any]:
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = client.get(url, headers=self.headers)
        except Exception as exc:
            raise RuntimeError(f"Network error requesting {url}: {exc}") from exc
        if resp.status_code != 200:
            raise RuntimeError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        data = resp.json()
        if not isinstance(data, dict):
            raise RuntimeError(f"Unexpected JSON root type from {url}")
        return data

    @staticmethod
    def _extract_ingredients(meal: Dict[str, Any]) -> List[Dict[str, str]]:
        ingredients: List[Dict[str, str]] = []
        for idx in range(1, 21):
            ing = str(meal.get(f"strIngredient{idx}") or "").strip()
            msr = str(meal.get(f"strMeasure{idx}") or "").strip()
            if ing:
                ingredients.append({"name": ing, "measure": msr})
        return ingredients

    def search_recipes(self, query: str = "chicken", limit: int = 10) -> Dict[str, Any]:
        """Search cooking recipes with ingredients and instructions via TheMealDB."""
        q = (query or "").strip()
        if not q:
            return {"ok": False, "error": "Query cannot be empty.", "meals": []}
        lim = max(1, min(int(limit or 10), 20))
        url = f"https://www.themealdb.com/api/json/v1/1/search.php?s={quote_plus(q)}"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "TheMealDB", "error": str(exc), "meals": []}

        raw_meals = data.get("meals") or []
        meals: List[Dict[str, Any]] = []
        for m in raw_meals[:lim]:
            meals.append(
                {
                    "id": m.get("idMeal") or "",
                    "name": m.get("strMeal") or "",
                    "category": m.get("strCategory") or "",
                    "area": m.get("strArea") or "",
                    "thumbnail": m.get("strMealThumb") or "",
                    "tags": [t.strip() for t in str(m.get("strTags") or "").split(",") if t.strip()],
                    "youtube": m.get("strYoutube") or "",
                    "ingredients": self._extract_ingredients(m),
                    "instructions": (m.get("strInstructions") or "").strip()[:1200],
                }
            )
        return {
            "ok": True,
            "source": "TheMealDB",
            "query": q,
            "count": len(meals),
            "meals": meals,
        }

    def get_recipes_by_category(
        self, category: str = "Seafood", limit: int = 12
    ) -> Dict[str, Any]:
        """List recipes in a specific category (e.g. Seafood, Beef, Vegetarian, Dessert)."""
        cat = (category or "Seafood").strip()
        lim = max(1, min(int(limit or 12), 25))
        url = f"https://www.themealdb.com/api/json/v1/1/filter.php?c={quote_plus(cat)}"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "TheMealDB", "error": str(exc), "meals": []}

        raw_meals = data.get("meals") or []
        meals = [
            {
                "id": m.get("idMeal") or "",
                "name": m.get("strMeal") or "",
                "thumbnail": m.get("strMealThumb") or "",
                "category": cat,
            }
            for m in raw_meals[:lim]
        ]
        return {
            "ok": True,
            "source": "TheMealDB",
            "category": cat,
            "count": len(meals),
            "meals": meals,
        }

    def lookup_food_nutrition(self, query: str = "banana", limit: int = 8) -> Dict[str, Any]:
        """Lookup calories, protein, carbs, fat, and Nutri-Score via OpenFoodFacts public API."""
        q = (query or "").strip()
        if not q:
            return {"ok": False, "error": "Food query cannot be empty.", "products": []}
        lim = max(1, min(int(limit or 8), 20))
        url = (
            f"https://world.openfoodfacts.org/cgi/search.pl?search_terms={quote_plus(q)}"
            f"&search_simple=1&action=process&json=1&page_size={lim}"
            "&fields=product_name,brands,nutriments,nutriscore_grade,serving_size,image_small_url"
        )
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "OpenFoodFacts", "error": str(exc), "products": []}

        raw_products = data.get("products") or []
        products: List[Dict[str, Any]] = []
        for p in raw_products[:lim]:
            nut = p.get("nutriments") or {}
            products.append(
                {
                    "name": p.get("product_name") or "",
                    "brands": p.get("brands") or "",
                    "serving_size": p.get("serving_size") or "100g",
                    "nutriscore": (p.get("nutriscore_grade") or "").upper(),
                    "calories_kcal_100g": nut.get("energy-kcal_100g"),
                    "protein_g_100g": nut.get("proteins_100g"),
                    "carbs_g_100g": nut.get("carbohydrates_100g"),
                    "fat_g_100g": nut.get("fat_100g"),
                    "sugar_g_100g": nut.get("sugars_100g"),
                    "fiber_g_100g": nut.get("fiber_100g"),
                    "image_url": p.get("image_small_url") or "",
                }
            )
        return {
            "ok": True,
            "source": "OpenFoodFacts",
            "query": q,
            "count": len(products),
            "products": products,
        }
