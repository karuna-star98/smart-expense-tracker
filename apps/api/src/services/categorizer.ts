import type { CategoryType } from "@prisma/client";
import { prisma } from "../prisma";
import { NaiveBayes, suggestRule } from "../categorize";

export interface Suggestion {
  categoryId: string;
  categoryName: string;
  type: CategoryType;
  source: "rule" | "ml";
  confidence: number;
}

/** Loads a user's categories once and (lazily) trains a Naive Bayes model on their labelled history. */
export class Categorizer {
  private constructor(
    private cats: Array<{ id: string; name: string; type: CategoryType }>,
    private model: NaiveBayes,
  ) {}

  static async forUser(userId: string): Promise<Categorizer> {
    const [cats, history] = await Promise.all([
      prisma.category.findMany({ where: { userId }, select: { id: true, name: true, type: true } }),
      prisma.transaction.findMany({
        where: { userId, categoryId: { not: null }, description: { not: null }, autoCategorized: false },
        orderBy: { date: "desc" },
        take: 1000,
        select: { description: true, categoryId: true },
      }),
    ]);
    const model = new NaiveBayes();
    for (const h of history) if (h.description && h.categoryId) model.train(h.description, h.categoryId);
    return new Categorizer(cats, model);
  }

  suggest(description: string | null | undefined, wantType?: CategoryType): Suggestion | null {
    if (!description || !description.trim()) return null;
    const rule = suggestRule(description);
    if (rule) {
      const type = rule.type ?? "EXPENSE";
      const cat = this.cats.find((c) => c.name.toLowerCase() === rule.cat.toLowerCase() && c.type === type);
      if (cat && (!wantType || cat.type === wantType)) {
        return { categoryId: cat.id, categoryName: cat.name, type: cat.type, source: "rule", confidence: 0.9 };
      }
    }
    const ml = this.model.predict(description);
    if (ml) {
      const cat = this.cats.find((c) => c.id === ml.label);
      if (cat && (!wantType || cat.type === wantType)) {
        return { categoryId: cat.id, categoryName: cat.name, type: cat.type, source: "ml", confidence: ml.confidence };
      }
    }
    return null;
  }

  byName(name: string, type?: CategoryType) {
    return this.cats.find((c) => c.name.toLowerCase() === name.toLowerCase() && (!type || c.type === type)) ?? null;
  }
}
