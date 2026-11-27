import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type {
  Product,
  Recipe,
  RecipeIngredient,
  VMenuAvailability,
} from '@/lib/types/database';
import { RecipesView } from './view';

export const metadata = { title: 'Recipes' };
export const dynamic = 'force-dynamic';

export default async function RecipesPage() {
  await requireTenant('/restaurant/recipes');
  const supabase = await createClient();

  const [recipesRes, ingredientsRes, productsRes, menuRes] = await Promise.all([
    supabase.from('recipes').select('*').order('created_at', { ascending: true }),
    supabase.from('recipe_ingredients').select('*'),
    supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase.from('v_menu_availability').select('*').order('name', { ascending: true }),
  ]);

  return (
    <RecipesView
      recipes={(recipesRes.data as Recipe[] | null) ?? []}
      ingredients={(ingredientsRes.data as RecipeIngredient[] | null) ?? []}
      products={(productsRes.data as Product[] | null) ?? []}
      menu={(menuRes.data as VMenuAvailability[] | null) ?? []}
    />
  );
}
