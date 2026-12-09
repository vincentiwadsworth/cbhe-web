-- Copias de capacitacion y sello: mismo esquema, mismo generador de codigo y mismo pipeline de QR.
-- Requiere la funcion generate-qr desplegada con capacitacion_prueba y sello_prueba en su lista.

create table if not exists public.capacitacion_prueba (like public.capacitacion including all);
create table if not exists public.sello_prueba (like public.sello including all);

drop trigger if exists trg_capacitacion_prueba on public.capacitacion_prueba;
create trigger trg_capacitacion_prueba before insert on public.capacitacion_prueba
for each row execute function public.set_capacitacion_code();

drop trigger if exists trg_sello_prueba on public.sello_prueba;
create trigger trg_sello_prueba before insert on public.sello_prueba
for each row execute function public.set_sello_code();

create or replace function public.prueba_qr() returns trigger
language plpgsql as $$
begin
  perform net.http_post(
    url := 'https://tczyzrlqrbjhskkocmia.supabase.co/functions/v1/generate-qr',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('record', to_jsonb(new), 'table', tg_table_name)
  );
  return new;
end $$;

drop trigger if exists trg_capacitacion_prueba_qr on public.capacitacion_prueba;
create trigger trg_capacitacion_prueba_qr after insert on public.capacitacion_prueba
for each row execute function public.prueba_qr();

drop trigger if exists trg_sello_prueba_qr on public.sello_prueba;
create trigger trg_sello_prueba_qr after insert on public.sello_prueba
for each row execute function public.prueba_qr();

grant all on public.capacitacion_prueba, public.sello_prueba to service_role;
