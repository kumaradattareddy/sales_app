# Rock Solid "No Holes" System: Assign on Save

To guarantee **Zero Holes** and **Zero Collisions** across 5 devices, we must switch to **"Assign on Save"**.

Instead of guessing the number early (which creates holes if you cancel), we assign the number **only when you successfully save the sale**.

## 1. Supabase SQL Setup

Run this in your **Supabase SQL Editor** to create the secure transaction function:

```sql
CREATE OR REPLACE FUNCTION submit_sale_transaction(
    _bill_date date,
    _customer_name text,
    _executive text,
    _total_amount numeric,
    _sale_data jsonb
)
RETURNS json
LANGUAGE plpgsql
AS $$
DECLARE
    -- Variables
    _new_bill_no text;
    _last_num int;
    _new_id bigint;
BEGIN
    -- 1. LOCK the table to prevent race conditions (Stop the world for milliseconds)
    LOCK TABLE public.sales_approvals IN EXCLUSIVE MODE;

    -- 2. Find the absolute latest Bill Number from BOTH tables
    -- (We assume format 'YYYY/NNN')
    SELECT COALESCE(MAX(CAST(substring(bill_no from '/(\d+)$') AS int)), 0)
    INTO _last_num
    FROM (
        SELECT bill_no FROM stock_moves WHERE kind = 'sale'
        UNION ALL
        SELECT bill_no FROM sales_approvals
    ) as combined_bills;

    -- 3. Calculate New Bill Number
    _new_bill_no := to_char(_bill_date, 'YYYY') || '/' || lpad(((_last_num + 1)::text), 3, '0');

    -- 4. Insert the Record
    -- We override the billNo inside the JSON data too
    _sale_data = jsonb_set(_sale_data, '{billNo}', to_jsonb(_new_bill_no));

    INSERT INTO public.sales_approvals (
        bill_no,
        bill_date,
        customer_name,
        executive,
        total_amount,
        status,
        sale_data
    )
    VALUES (
        _new_bill_no,
        _bill_date,
        _customer_name,
        _executive,
        _total_amount,
        'pending',
        _sale_data
    )
    RETURNING id INTO _new_id;

    -- 5. Return the assigned Bill Number
    RETURN json_build_object(
        'success', true,
        'bill_no', _new_bill_no,
        'id', _new_id
    );
END;
$$;
```

## 2. Advantages

1.  **Zero Holes:** A number is only used if the sale is saved.
2.  **Zero Collisions:** The database handles the queue.
3.  **Consistency:** 5 users can save at once, and they will get 101, 102, 103, 104, 105 perfect order.
