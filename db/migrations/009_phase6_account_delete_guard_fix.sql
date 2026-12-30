-- 修复注销去标识化触发器：不同表字段不同，不能直接访问 record 上不存在的列。
CREATE OR REPLACE FUNCTION ai_recruit_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.allow_financial_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE'
     AND current_setting('app.allow_account_deletion', true) = 'on' THEN
    IF TG_TABLE_NAME = 'audit_logs'
       AND (to_jsonb(OLD) ->> 'actor_user_id') IS NOT NULL
       AND (to_jsonb(NEW) ->> 'actor_user_id') IS NULL
       AND (to_jsonb(NEW) - 'actor_user_id') = (to_jsonb(OLD) - 'actor_user_id') THEN
      RETURN NEW;
    END IF;
    IF TG_TABLE_NAME IN ('ai_credit_transactions', 'billing_order_refunds')
       AND (to_jsonb(OLD) ->> 'user_id') IS NOT NULL
       AND (to_jsonb(NEW) ->> 'user_id') IS NULL
       AND (to_jsonb(NEW) - 'user_id') = (to_jsonb(OLD) - 'user_id') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'append-only table: % cannot be updated or deleted', TG_TABLE_NAME;
END;
$$;
