-- ==============================================================================
-- Synthetic Seed Data for EnterpriseX ERP (Non-Production / Assessment Sandbox)
-- ==============================================================================

INSERT INTO organizations (id, code, name, base_currency)
VALUES ('11111111-1111-1111-1111-111111111111', 'EX-CORP', 'EnterpriseX Synthetic Corp', 'USD')
ON CONFLICT (code) DO NOTHING;

INSERT INTO branches (id, organization_id, code, name, country_code)
VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111111', 'HQ-US', 'North America HQ', 'US'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111111', 'APAC-IN', 'Bengaluru Operations', 'IN')
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO departments (id, organization_id, branch_id, code, name, cost_center)
VALUES
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'PROC', 'Procurement', 'CC-100'),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'FIN',  'Corporate Finance', 'CC-200'),
  ('33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'OPS',  'Warehouse Operations', 'CC-300')
ON CONFLICT (branch_id, code) DO NOTHING;

INSERT INTO warehouses (id, organization_id, branch_id, code, name)
VALUES
  ('44444444-4444-4444-4444-444444444401', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222201', 'WH-MAIN', 'Central Distribution Center'),
  ('44444444-4444-4444-4444-444444444402', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222202', 'WH-APAC', 'APAC Fulfillment Hub')
ON CONFLICT (organization_id, code) DO NOTHING;

-- Standard Chart of Accounts (Double-Entry Core)
INSERT INTO chart_of_accounts (id, organization_id, account_code, account_name, account_type, normal_balance, is_control_acct)
VALUES
  ('55555555-5555-5555-5555-555555551000', '11111111-1111-1111-1111-111111111111', '1000', 'Cash & Operating Bank', 'ASSET', 'DEBIT', TRUE),
  ('55555555-5555-5555-5555-555555551200', '11111111-1111-1111-1111-111111111111', '1200', 'Accounts Receivable', 'ASSET', 'DEBIT', TRUE),
  ('55555555-5555-5555-5555-555555551400', '11111111-1111-1111-1111-111111111111', '1400', 'Inventory Asset', 'ASSET', 'DEBIT', TRUE),
  ('55555555-5555-5555-5555-555555551500', '11111111-1111-1111-1111-111111111111', '1500', 'Input Tax Receivable', 'ASSET', 'DEBIT', FALSE),
  ('55555555-5555-5555-5555-555555552000', '11111111-1111-1111-1111-111111111111', '2000', 'Accounts Payable', 'LIABILITY', 'CREDIT', TRUE),
  ('55555555-5555-5555-5555-555555552100', '11111111-1111-1111-1111-111111111111', '2100', 'GRNI Accrued Liabilities', 'LIABILITY', 'CREDIT', TRUE),
  ('55555555-5555-5555-5555-555555552200', '11111111-1111-1111-1111-111111111111', '2200', 'Output Tax Payable', 'LIABILITY', 'CREDIT', FALSE),
  ('55555555-5555-5555-5555-555555553000', '11111111-1111-1111-1111-111111111111', '3000', 'Retained Earnings', 'EQUITY', 'CREDIT', FALSE),
  ('55555555-5555-5555-5555-555555554000', '11111111-1111-1111-1111-111111111111', '4000', 'Product Sales Revenue', 'REVENUE', 'CREDIT', FALSE),
  ('55555555-5555-5555-5555-555555555000', '11111111-1111-1111-1111-111111111111', '5000', 'Cost of Goods Sold', 'EXPENSE', 'DEBIT', FALSE)
ON CONFLICT (organization_id, account_code) DO NOTHING;

-- Fiscal Periods (Closed vs Open for validation testing)
INSERT INTO fiscal_periods (id, organization_id, period_code, start_date, end_date, status)
VALUES
  ('66666666-6666-6666-6666-666666662610', '11111111-1111-1111-1111-111111111111', '2026-10', '2026-10-01', '2026-10-31', 'CLOSED'),
  ('66666666-6666-6666-6666-666666662611', '11111111-1111-1111-1111-111111111111', '2026-11', '2026-11-01', '2026-11-30', 'OPEN'),
  ('66666666-6666-6666-6666-666666662612', '11111111-1111-1111-1111-111111111111', '2026-12', '2026-12-01', '2026-12-31', 'OPEN')
ON CONFLICT (organization_id, period_code) DO NOTHING;

-- Synthetic Users (bcrypt placeholder hash for local sandbox password "ChangeMe!123")
INSERT INTO users (id, organization_id, email, full_name, password_hash, role)
VALUES
  ('77777777-7777-7777-7777-777777777701', '11111111-1111-1111-1111-111111111111', 'admin@enterprisex.local', 'ERP Administrator', '$2b$10$syntheticPlaceholderHashOnlyForLocalDev000000000000001', 'erp_admin'),
  ('77777777-7777-7777-7777-777777777702', '11111111-1111-1111-1111-111111111111', 'procurement@enterprisex.local', 'Procurement Officer', '$2b$10$syntheticPlaceholderHashOnlyForLocalDev000000000000002', 'procurement_officer'),
  ('77777777-7777-7777-7777-777777777703', '11111111-1111-1111-1111-111111111111', 'warehouse@enterprisex.local', 'Warehouse Operator', '$2b$10$syntheticPlaceholderHashOnlyForLocalDev000000000000003', 'warehouse_operator'),
  ('77777777-7777-7777-7777-777777777704', '11111111-1111-1111-1111-111111111111', 'sales@enterprisex.local', 'Sales Representative', '$2b$10$syntheticPlaceholderHashOnlyForLocalDev000000000000004', 'sales_user'),
  ('77777777-7777-7777-7777-777777777705', '11111111-1111-1111-1111-111111111111', 'finance@enterprisex.local', 'Finance Officer', '$2b$10$syntheticPlaceholderHashOnlyForLocalDev000000000000005', 'finance_officer'),
  ('77777777-7777-7777-7777-777777777706', '11111111-1111-1111-1111-111111111111', 'manager@enterprisex.local', 'Department Manager', '$2b$10$syntheticPlaceholderHashOnlyForLocalDev000000000000006', 'department_manager')
ON CONFLICT (email) DO NOTHING;

-- Approval Limits
INSERT INTO approval_limits (organization_id, user_id, document_type, max_amount, department_id)
VALUES
  ('11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777706', 'PURCHASE_ORDER', 25000.00, '33333333-3333-3333-3333-333333333301'),
  ('11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777705', 'VENDOR_INVOICE', 100000.00, '33333333-3333-3333-3333-333333333302'),
  ('11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777701', 'PURCHASE_ORDER', 1000000.00, NULL)
ON CONFLICT DO NOTHING;

-- Vendors & Items
INSERT INTO vendors (id, organization_id, vendor_code, name, tax_id, payment_terms)
VALUES
  ('88888888-8888-8888-8888-888888888801', '11111111-1111-1111-1111-111111111111', 'VEND-001', 'Apex Industrial Supply Co.', 'US-TAX-9901', 30),
  ('88888888-8888-8888-8888-888888888802', '11111111-1111-1111-1111-111111111111', 'VEND-002', 'Global Components Ltd.', 'US-TAX-9902', 45)
ON CONFLICT (organization_id, vendor_code) DO NOTHING;

INSERT INTO items (id, organization_id, sku, name, uom, inventory_acct_id, cogs_acct_id, reorder_point)
VALUES
  ('99999999-9999-9999-9999-999999999901', '11111111-1111-1111-1111-111111111111', 'SKU-SRV-01', 'Enterprise Rack Server Unit', 'EA', '55555555-5555-5555-5555-555555551400', '55555555-5555-5555-5555-555555555000', 10),
  ('99999999-9999-9999-9999-999999999902', '11111111-1111-1111-1111-111111111111', 'SKU-SW-48P', '48-Port Managed Core Switch', 'EA', '55555555-5555-5555-5555-555555551400', '55555555-5555-5555-5555-555555555000', 25)
ON CONFLICT (organization_id, sku) DO NOTHING;

INSERT INTO customers (id, organization_id, customer_code, name, credit_limit, payment_terms)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa01', '11111111-1111-1111-1111-111111111111', 'CUST-001', 'Meridian Cloud Systems', 250000.00, 30)
ON CONFLICT (organization_id, customer_code) DO NOTHING;
