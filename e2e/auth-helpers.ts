import { expect, type Page } from '@playwright/test';
import { randomBytes, randomUUID, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import pg from 'pg';
import { getDatabaseConnection } from '../src/server/db/connection.mjs';

export async function seedTestUser(name: string, email: string, password: string) {
  if (!process.env.TEST_DATABASE_SCHEMA) throw new Error('A disposable test schema is required.');
  const client = new pg.Client(getDatabaseConnection());
  const salt = randomBytes(16).toString('hex');
  const hash = await promisify(scrypt)(password, salt, 64) as Buffer;
  const now = new Date().toISOString();
  try {
    await client.connect();
    await client.query(`
      INSERT INTO users (id, name, email, password_hash, session_token, created_at, updated_at, last_active_at)
      VALUES ($1, $2, $3, $4, $5, $6, $6, $6)
    `, [randomUUID(), name, email.toLowerCase(), salt + ':' + hash.toString('hex'), randomUUID(), now]);
  } finally {
    await client.end();
  }
}

export async function signInIsolatedTestUser(page: Page) {
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  testCredentialsRequired(email, password);

  await page.goto('/login');
  await page.getByRole('textbox', { name: /email/i }).fill(email!);
  await page.getByLabel(/password/i).first().fill(password!);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function signInAdminUser(page: Page) {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@smartresume.ai';
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) throw new Error('The isolated test runner must supply ADMIN_PASSWORD.');

  await page.goto('/admin/login');
  await page.locator('input#admin-email').fill(adminEmail);
  await page.locator('input#admin-password').fill(adminPassword);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/, { timeout: 20_000 });
}

function testCredentialsRequired(email?: string, password?: string): asserts email is string {
  if (!email || !password) throw new Error('E2E_TEST_EMAIL and E2E_TEST_PASSWORD are required for authenticated browser tests.');
}
