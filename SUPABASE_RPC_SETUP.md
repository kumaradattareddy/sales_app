# Rock Solid Bill Numbering: Server-Side Sequence

To solve the consistency issues across 5 devices permanently, we will move the "next bill number" logic from the **Phone (Client)** to the **Database (Server)**.

This ensures that even if 5 people click "Next" at the exact same millisecond, the Database will queue them and assign unique numbers (101, 102, 103...) without any collisions.

## 1. Create a Sequence Counter Table

First, we create a tiny table to keep track of the "last used number". Run this in the **Supabase SQL Editor**:

```sql
-- 1. Create a table to store the counter
CREATE TABLE public.bill_counters (
    year int PRIMARY KEY,
    last_bill_no int NOT NULL
);

-- 2. Initialize it for the current year (start at 0, so first bill is 1)
-- CHANGE 2026 TO CURRENT YEAR IF NEEDED
INSERT INTO public.bill_counters (year, last_bill_no)
VALUES (2026, 0);

-- 3. Allow everyone to read it (but only the Function will update it)
ALTER TABLE public.bill_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow read" ON public.bill_counters FOR SELECT USING (true);
```

## 2. Create the "Get Next Number" Function (RPC)

This is the magic part. This function locks the counter row, increments it, inserts the reservation, and returns the number in ONE atomic step.

```sql
CREATE OR REPLACE FUNCTION get_next_bill_no(
    _year int,
    _bill_prefix text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
AS $$
DECLARE
    new_num int;
    new_bill_str text;
    new_reservation_id bigint;
BEGIN
    -- 1. LOCK and UPDATE the counter atomically
    -- This forces everyone else to wait their turn (milliseconds)
    UPDATE public.bill_counters
    SET last_bill_no = last_bill_no + 1
    WHERE year = _year
    RETURNING last_bill_no INTO new_num;

    -- 2. Format the Bill Number (e.g. "2026/001")
    -- Adjust formatting as needed (e.g. pad to 3 digits)
    new_bill_str := _year || '/' || lpad(new_num::text, 3, '0');

    -- 3. Create the Draft Reservation Immediately
    INSERT INTO public.sales_approvals (bill_no, status, created_at, sale_data)
    VALUES (new_bill_str, 'draft', now(), '{}'::jsonb)
    RETURNING id INTO new_reservation_id;

    -- 4. Return both the ID and the String
    RETURN json_build_object(
        'bill_no', new_bill_str,
        'reservation_id', new_reservation_id
    );
END;
$$;
```

## 3. Usage in App (React Native)

Now your app becomes very simple. No loops, no checks. Just ask for a number.

```typescript
// Inside next() function or useEffect...

const { data, error } = await supabase.rpc("get_next_bill_no", {
  _year: 2026,
});

if (data) {
  console.log("My New Bill:", data.bill_no); // "2026/105"
  console.log("My Lock ID:", data.reservation_id);

  setSale((s) => ({ ...s, billNo: data.bill_no }));
  setReservationId(data.reservation_id);
}
```

## Why is this Rock Solid?

- **Atomicity:** The `UPDATE ... RETURNING` statement is atomic. The database effectively says "STOP to everyone else", increments the number, hands it to you, and then says "Next please".
- **No Network Race:** The logic happens inside the database data center, not over the 4G/WiFi network.
- **Sequential:** It guarantees 1, 2, 3, 4, 5. No skipping (unless you cancel a draft, which leaves a hole, but prevents duplicates).
