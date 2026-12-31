/* Browser and Node-compatible controller; Supabase enforces ownership with RLS. */
(function (root) {
  function localDay() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function cleanMeals(meals) {
    if (!Array.isArray(meals) || meals.length > 100) throw new Error('Demasiadas comidas. Máximo 100 por día.');
    return meals.map(meal => {
      if (!meal || typeof meal.nombre !== 'string') throw new Error('Comida inválida.');
      const result = { nombre: meal.nombre.slice(0, 200), hora: String(meal.hora || '').slice(0, 30) };
      for (const key of ['calorias', 'proteinas', 'carbohidratos', 'grasas']) {
        if (typeof meal[key] !== 'number' || !Number.isFinite(meal[key]) || meal[key] < 0 || meal[key] > 100000) throw new Error('Valores nutricionales inválidos.');
        result[key] = meal[key];
      }
      // Photos and chat are deliberately NOT uploaded to the database.
      return result;
    });
  }

  class Controller {
    constructor(client, callbacks, day = localDay) {
      this.client = client;
      this.callbacks = callbacks;
      this.today = day;
      this.user = null;
      this.epoch = 0;
      this.ready = false;
      this.busy = false;
    }
    status(message) { this.callbacks.status(message); }
    setSession(session) {
      const user = session?.user || null;
      if (this.user?.id === user?.id) return;
      this.user = user;
      this.epoch++;
      this.ready = false;
      this.busy = false;
      this.profile = null;
      this.daily = null;
      this.callbacks.account(user);
      this.status(user ? 'Cargando tu cuenta…' : 'Modo local: no se sincroniza.');
    }
    async refresh() {
      if (!this.user || this.busy) return false;
      const epoch = this.epoch;
      const id = this.user.id;
      const day = this.today();
      this.busy = true;
      this.status('Sincronizando…');
      try {
        const [profile, daily] = await Promise.all([
          this.client.from('caloria_profiles').select('goal,version').eq('user_id', id).maybeSingle(),
          this.client.from('caloria_days').select('meals,water,version').eq('user_id', id).eq('day', day).maybeSingle()
        ]);
        if (epoch !== this.epoch) return false;
        if (profile.error || daily.error) throw new Error('No se pudo leer la cuenta. Verificá conexión, SQL y políticas de Supabase.');
        const meals = cleanMeals(daily.data?.meals || []);
        const goal = profile.data?.goal ?? 2000;
        const water = daily.data?.water ?? 0;
        if (!Number.isInteger(goal) || goal < 800 || goal > 10000 || !Number.isInteger(water) || water < 0 || water > 20) throw new Error('Datos de cuenta inválidos.');
        this.profile = profile.data;
        this.daily = daily.data;
        this.day = day;
        this.ready = true;
        this.callbacks.state({ goal, meals, water });
        this.status('Sincronizado. Usá Actualizar para traer cambios de otro dispositivo.');
        return true;
      } catch (error) {
        if (epoch === this.epoch) {
          this.ready = false;
          this.status(error.message || 'No se pudo sincronizar. Reintentá con Actualizar.');
        }
        return false;
      } finally {
        if (epoch === this.epoch) this.busy = false;
      }
    }
    async save(kind, changes) {
      if (!this.user || !this.ready || this.busy) {
        this.status('Esperá la sincronización o tocá Actualizar antes de editar.');
        return false;
      }
      if (this.day !== this.today()) {
        await this.refresh();
        this.status('Comenzó un nuevo día. Revisá los datos y repetí el cambio.');
        return false;
      }
      const epoch = this.epoch;
      const id = this.user.id;
      const profile = kind === 'profile';
      const previous = profile ? this.profile : this.daily;
      const table = profile ? 'caloria_profiles' : 'caloria_days';
      this.busy = true;
      this.status('Guardando…');
      let conflict = false;
      try {
        const fields = profile ? { goal: changes.goal } : { meals: cleanMeals(changes.meals), water: changes.water };
        const version = previous?.version || 0;
        const row = { ...fields, version: version + 1 };
        let query;
        if (previous) {
          query = this.client.from(table).update(row).eq('user_id', id).eq('version', version);
          if (!profile) query = query.eq('day', this.day);
        } else {
          query = this.client.from(table).insert({ ...row, user_id: id, ...(profile ? {} : { day: this.day }) });
        }
        const result = await query.select().maybeSingle();
        if (epoch !== this.epoch) return false;
        conflict = result.error?.code === '23505' || (!result.error && !result.data);
        if (conflict) return false;
        if (result.error) throw new Error('No se pudo confirmar el guardado. Tocá Actualizar antes de reintentar; el cambio podría haberse guardado.');
        if (profile) this.profile = result.data;
        else this.daily = result.data;
        this.callbacks.state({
          goal: this.profile?.goal ?? 2000,
          meals: cleanMeals(this.daily?.meals || []),
          water: this.daily?.water ?? 0
        });
        this.status('Guardado en tu cuenta.');
        return true;
      } catch (error) {
        if (epoch === this.epoch) {
          this.ready = false;
          this.status(error.message || 'No se pudo guardar. Tocá Actualizar.');
        }
        return false;
      } finally {
        if (epoch === this.epoch) {
          this.busy = false;
          if (conflict) {
            const refreshed = await this.refresh();
            if (epoch === this.epoch && refreshed) this.status('Hubo cambios desde otro dispositivo. Cargamos la versión actual; revisala y repetí tu cambio.');
          }
        }
      }
    }
  }
  root.CaloriaSync = { Controller, cleanMeals, localDay };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CaloriaSync;
})(typeof window !== 'undefined' ? window : globalThis);
