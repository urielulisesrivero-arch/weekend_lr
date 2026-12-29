import { Field } from "@/shared/components/field";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";
import { SEARCH_MAX_LENGTH } from "../domain/search";

export function UserSearch({ search }: { search: string }) {
  return (
    // The key empties the input after choosing to see every account.
    <form key={search} role="search">
      <Field
        label="Buscar por nombre, teléfono o correo"
        name="search"
        type="search"
        maxLength={SEARCH_MAX_LENGTH}
        defaultValue={search}
      />
      <button>
        <Icon name="search" />
        Buscar
      </button>{" "}
      {search && <Link href="/admin/users">Ver todos</Link>}
    </form>
  );
}
