from skill_recipe_nutrition_client import RecipeNutritionClient


def test_search_recipes_and_category(monkeypatch):
    c = RecipeNutritionClient()
    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "meals": [
                {
                    "idMeal": "52772",
                    "strMeal": "Teriyaki Chicken Casserole",
                    "strCategory": "Chicken",
                    "strArea": "Japanese",
                    "strMealThumb": "https://img/chk.jpg",
                    "strTags": "Meat,Casserole",
                    "strYoutube": "https://youtube.com/watch?v=1",
                    "strInstructions": "Cook chicken and glaze.",
                    "strIngredient1": "soy sauce",
                    "strMeasure1": "3/4 cup",
                    "strIngredient2": "chicken thighs",
                    "strMeasure2": "1 lb",
                    "strIngredient3": "",
                    "strMeasure3": "",
                }
            ]
        },
    )
    res = c.search_recipes("chicken", 5)
    assert res["ok"] is True
    assert res["count"] == 1
    assert res["meals"][0]["ingredients"] == [
        {"name": "soy sauce", "measure": "3/4 cup"},
        {"name": "chicken thighs", "measure": "1 lb"},
    ]

    cat = c.get_recipes_by_category("Chicken", 5)
    assert cat["ok"] is True
    assert cat["meals"][0]["name"] == "Teriyaki Chicken Casserole"


def test_lookup_food_nutrition_and_errors(monkeypatch):
    c = RecipeNutritionClient()
    assert c.search_recipes("")["ok"] is False
    assert c.lookup_food_nutrition("")["ok"] is False

    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "products": [
                {
                    "product_name": "Fresh Banana",
                    "brands": "Organic Farm",
                    "serving_size": "100g",
                    "nutriscore_grade": "a",
                    "image_small_url": "https://img/banana.jpg",
                    "nutriments": {
                        "energy-kcal_100g": 89,
                        "proteins_100g": 1.1,
                        "carbohydrates_100g": 22.8,
                        "fat_100g": 0.3,
                        "sugars_100g": 12.2,
                        "fiber_g_100g": 2.6,
                    },
                }
            ]
        },
    )
    nut = c.lookup_food_nutrition("banana", 4)
    assert nut["ok"] is True
    assert nut["products"][0]["nutriscore"] == "A"
    assert nut["products"][0]["calories_kcal_100g"] == 89

    monkeypatch.setattr(c, "_get_json", lambda url: (_ for _ in ()).throw(RuntimeError("Timeout")))
    err = c.lookup_food_nutrition("apple")
    assert err["ok"] is False and "Timeout" in err["error"]
