-- La descripción de una tarea: JSON de TipTap básico (negrita, cursiva, enlaces y listas), ya validado por el Worker.
-- Nula si no tiene. El texto plano para buscar se deriva al responder; no se guarda.
ALTER TABLE tasks ADD COLUMN description TEXT;
