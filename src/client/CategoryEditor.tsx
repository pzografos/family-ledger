import type { Category } from '../shared/types.ts'
import { api } from './api.ts'
import { Name, NameForm } from './Name.tsx'

interface Props {
  categories: Category[]
  /** Reloads the categories. */
  onChanged: () => Promise<void>
}

export function CategoryEditor({ categories, onChanged }: Props) {
  async function run(change: Promise<void>) {
    await change
    await onChanged()
  }

  return (
    <section className="card">
      <p className="muted">
        Renaming also updates the expenses that use the name. Deleting leaves them as they are.
      </p>
      <ul className="categories">
        {categories.map((category) => (
          <li key={category.id}>
            <Name
              name={category.name}
              onRename={(name) => run(api.renameCategory(category.id, name))}
              onRemove={() => run(api.removeCategory(category.id))}
            />
            <ul>
              {category.subcategories.map((sub) => (
                <li key={sub.id}>
                  <Name
                    name={sub.name}
                    onRename={(name) => run(api.renameSubcategory(sub.id, name))}
                    onRemove={() => run(api.removeSubcategory(sub.id))}
                  />
                </li>
              ))}
              <li>
                <NameForm
                  label={`New subcategory of ${category.name}`}
                  placeholder="New subcategory"
                  action="Add"
                  onSubmit={(name) => run(api.addSubcategory(category.id, name))}
                />
              </li>
            </ul>
          </li>
        ))}
        <li>
          <NameForm
            label="New category"
            placeholder="New category"
            action="Add"
            onSubmit={(name) => run(api.addCategory(name))}
          />
        </li>
      </ul>
    </section>
  )
}
