import { readFile } from 'node:fs/promises';

export async function initializeSchema(pool) {
  const sql=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
  for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await pool.query(statement);
  try{
    await pool.query('SELECT display_name FROM users LIMIT 0');
  }catch(error){
    if(error.code==='ER_BAD_FIELD_ERROR')throw Object.assign(new Error('Database migration required: ask the database administrator to apply server/migrations/001-display-name.sql before deploying. See DATABASE.md.'),{code:'MIGRATION_REQUIRED'});
    throw error;
  }
}
