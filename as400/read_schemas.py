import json
# Show all columns for BIKAM1 and BIKOM3
for f in ['BIKAM1', 'BIKOM3']:
    data = json.load(open(f'iszdta/{f}.schema.json', encoding='utf-8'))
    print(f'\n=== {f} - ALL {len(data)} columns ===')
    for c in data:
        print(f"  {c['column_name']:<12} {c['data_type']:<10} ({c['length']}, scale={c.get('scale')})")
