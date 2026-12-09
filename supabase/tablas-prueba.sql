-- Copias de capacitacion y sello para probar la emisión y el QR sin tocar los certificados reales. Requiere public.set_capacitacion_code(), public.set_sello_code() y la función generate-qr desplegada.
-- Idempotente: se puede correr de nuevo sin errores ni cambios.

create table if not exists public.capacitacion_test (like public.capacitacion including all);
create table if not exists public.sello_test (like public.sello including all);

drop trigger if exists trg_capacitacion_test_code on public.capacitacion_test;
create trigger trg_capacitacion_test_code
  before insert on public.capacitacion_test
  for each row execute function public.set_capacitacion_code();

drop trigger if exists trg_sello_test_code on public.sello_test;
create trigger trg_sello_test_code
  before insert on public.sello_test
  for each row execute function public.set_sello_code();

create or replace function public.generar_qr_copia()
returns trigger
language plpgsql
as $$
begin
  perform net.http_post(
    url := 'https://tczyzrlqrbjhskkocmia.supabase.co/functions/v1/generate-qr',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('record', to_jsonb(new), 'table', tg_table_name)
  );
  return new;
end $$;

drop trigger if exists trg_capacitacion_test_qr on public.capacitacion_test;
create trigger trg_capacitacion_test_qr
  after insert on public.capacitacion_test
  for each row execute function public.generar_qr_copia();

drop trigger if exists trg_sello_test_qr on public.sello_test;
create trigger trg_sello_test_qr
  after insert on public.sello_test
  for each row execute function public.generar_qr_copia();

grant all on public.capacitacion_test, public.sello_test to service_role;

-- Las copias se leen con la clave publishable para marcar duplicadas y mostrar el QR.
drop policy if exists anon_select_capacitacion_test on public.capacitacion_test;
create policy anon_select_capacitacion_test
  on public.capacitacion_test for select to anon using (true);

drop policy if exists anon_select_sello_test on public.sello_test;
create policy anon_select_sello_test
  on public.sello_test for select to anon using (true);