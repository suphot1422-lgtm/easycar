from app.schemas.setup1 import SetupArPaymentCreate

print("SetupArPaymentCreate fields:")
for field_name, field in SetupArPaymentCreate.model_fields.items():
    print(f"  {field_name}: required={field.is_required()}, default={field.default}")
