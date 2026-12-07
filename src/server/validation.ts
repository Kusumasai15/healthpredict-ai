import type {
  AlgorithmId,
  CardiovascularAssessmentInput,
  ConditionId,
  DiabetesAssessmentInput,
} from '../ml/types';

export interface ValidationIssue {
  field: string;
  message: string;
}

function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function optionalFiniteInRange(
  val: unknown,
  min: number,
  max: number
): { valid: boolean; value?: number } {
  if (val === undefined || val === null || val === '') return { valid: true, value: undefined };
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) return { valid: false };
  return { valid: true, value: num };
}

export function validateRegistration(body: Record<string, unknown>): {
  errors: ValidationIssue[];
  data?: { fullName: string; email: string; password: string };
} {
  const errors: ValidationIssue[] = [];
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword =
    typeof body.confirmPassword === 'string' ? body.confirmPassword : undefined;

  if (fullName.length < 2 || fullName.length > 80) {
    errors.push({ field: 'fullName', message: 'Full name must be between 2 and 80 characters.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push({ field: 'email', message: 'Enter a valid email address.' });
  }
  if (password.length < 8 || password.length > 128) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters long.' });
  }
  if (confirmPassword !== undefined && confirmPassword !== password) {
    errors.push({ field: 'confirmPassword', message: 'Passwords do not match.' });
  }

  if (errors.length > 0) return { errors };
  return { errors: [], data: { fullName, email, password } };
}

export function validateAssessmentRequest(body: Record<string, unknown>): {
  errors: ValidationIssue[];
  condition?: ConditionId;
  algorithm?: AlgorithmId;
  diabetesInput?: DiabetesAssessmentInput;
  cardioInput?: CardiovascularAssessmentInput;
} {
  const errors: ValidationIssue[] = [];
  const condition = body.condition;
  if (condition !== 'diabetes' && condition !== 'cardiovascular') {
    errors.push({ field: 'condition', message: 'Select either diabetes or cardiovascular assessment.' });
    return { errors };
  }

  const algRaw = body.algorithm;
  let algorithm: AlgorithmId | undefined;
  if (
    algRaw === 'logistic_regression' ||
    algRaw === 'random_forest' ||
    algRaw === 'gradient_boosting'
  ) {
    algorithm = algRaw;
  }

  const age = Number(body.age);
  const bmiRaw = optionalFiniteInRange(body.bmi, 10, 75);
  const glucoseRaw = optionalFiniteInRange(body.glucose, 40, 450);
  const bloodPressure = Number(body.bloodPressure);
  const cholesterolRaw = optionalFiniteInRange(body.cholesterol, 80, 600);
  const genderRaw =
    body.gender === 'female' || body.gender === 'male' || body.gender === 'other'
      ? body.gender
      : '';

  if (!isFiniteInRange(age, 18, 110)) {
    errors.push({ field: 'age', message: 'Age must be between 18 and 110 years.' });
  }

  if (condition === 'diabetes') {
    if (!bmiRaw.valid || bmiRaw.value === undefined) {
      errors.push({ field: 'bmi', message: 'BMI is required and must be between 10 and 75 kg/m2.' });
    }
    if (!glucoseRaw.valid || glucoseRaw.value === undefined) {
      errors.push({ field: 'glucose', message: 'Blood glucose is required (40–450 mg/dL).' });
    }
    if (!isFiniteInRange(bloodPressure, 35, 160)) {
      errors.push({ field: 'bloodPressure', message: 'Diastolic blood pressure must be between 35 and 160 mm Hg.' });
    }
    if (!cholesterolRaw.valid) {
      errors.push({ field: 'cholesterol', message: 'Cholesterol must be between 80 and 600 mg/dL.' });
    }
    const pregnancies = optionalFiniteInRange(body.pregnancies, 0, 20);
    if (!pregnancies.valid) {
      errors.push({ field: 'pregnancies', message: 'Pregnancies must be between 0 and 20.' });
    }
    const insulin = optionalFiniteInRange(body.insulin, 5, 900);
    if (!insulin.valid) {
      errors.push({ field: 'insulin', message: 'Serum insulin must be between 5 and 900 mu U/mL.' });
    }
    const skinThickness = optionalFiniteInRange(body.skinThickness, 5, 99);
    if (!skinThickness.valid) {
      errors.push({ field: 'skinThickness', message: 'Skinfold thickness must be between 5 and 99 mm.' });
    }
    const dpf = optionalFiniteInRange(body.diabetesPedigree, 0.05, 2.6);
    if (!dpf.valid) {
      errors.push({ field: 'diabetesPedigree', message: 'Diabetes pedigree index must be between 0.05 and 2.60.' });
    }

    if (errors.length > 0) return { errors };
    return {
      errors: [],
      condition,
      algorithm,
      diabetesInput: {
        age,
        gender: genderRaw,
        bmi: bmiRaw.value!,
        glucose: glucoseRaw.value!,
        bloodPressure,
        cholesterol: cholesterolRaw.value,
        pregnancies: pregnancies.value,
        insulin: insulin.value,
        skinThickness: skinThickness.value,
        diabetesPedigree: dpf.value,
      },
    };
  }

  // Cardiovascular validation
  if (!isFiniteInRange(bloodPressure, 70, 240)) {
    errors.push({ field: 'bloodPressure', message: 'Resting systolic blood pressure must be between 70 and 240 mm Hg.' });
  }
  if (!cholesterolRaw.valid || cholesterolRaw.value === undefined) {
    errors.push({ field: 'cholesterol', message: 'Total cholesterol is required (80–600 mg/dL).' });
  }
  if (!bmiRaw.valid) {
    errors.push({ field: 'bmi', message: 'BMI must be between 10 and 75 kg/m2.' });
  }
  if (!glucoseRaw.valid) {
    errors.push({ field: 'glucose', message: 'Blood glucose must be between 40 and 450 mg/dL.' });
  }

  const maxHeartRate = optionalFiniteInRange(body.maxHeartRate, 55, 220);
  if (!maxHeartRate.valid) {
    errors.push({ field: 'maxHeartRate', message: 'Max heart rate must be between 55 and 220 bpm.' });
  }
  const stDepression = optionalFiniteInRange(body.stDepression, 0, 7);
  if (!stDepression.valid) {
    errors.push({ field: 'stDepression', message: 'ST depression must be between 0.0 and 7.0 mm.' });
  }
  const cp = optionalFiniteInRange(body.chestPainType, 1, 4);
  if (!cp.valid) {
    errors.push({ field: 'chestPainType', message: 'Chest pain type must be 1–4.' });
  }
  const exang = optionalFiniteInRange(body.exerciseAngina, 0, 1);
  if (!exang.valid) {
    errors.push({ field: 'exerciseAngina', message: 'Exercise angina must be 0 or 1.' });
  }
  const restecg = optionalFiniteInRange(body.restingEcg, 0, 2);
  if (!restecg.valid) {
    errors.push({ field: 'restingEcg', message: 'Resting ECG must be 0, 1, or 2.' });
  }
  const slope = optionalFiniteInRange(body.stSlope, 1, 3);
  if (!slope.valid) {
    errors.push({ field: 'stSlope', message: 'ST slope must be 1, 2, or 3.' });
  }
  const ca = optionalFiniteInRange(body.majorVessels, 0, 3);
  if (!ca.valid) {
    errors.push({ field: 'majorVessels', message: 'Major vessels must be 0–3.' });
  }
  const thalRaw = body.thalassemia === undefined || body.thalassemia === null || body.thalassemia === ''
    ? undefined
    : Number(body.thalassemia);
  if (thalRaw !== undefined && thalRaw !== 3 && thalRaw !== 6 && thalRaw !== 7) {
    errors.push({ field: 'thalassemia', message: 'Thalassemia code must be 3 (normal), 6 (fixed), or 7 (reversible).' });
  }

  if (errors.length > 0) return { errors };
  return {
    errors: [],
    condition,
    algorithm,
    cardioInput: {
      age,
      gender: genderRaw,
      bmi: bmiRaw.value,
      glucose: glucoseRaw.value,
      bloodPressure,
      cholesterol: cholesterolRaw.value!,
      chestPainType: cp.value as 1 | 2 | 3 | 4 | undefined,
      maxHeartRate: maxHeartRate.value,
      exerciseAngina: exang.value as 0 | 1 | undefined,
      stDepression: stDepression.value,
      restingEcg: restecg.value as 0 | 1 | 2 | undefined,
      stSlope: slope.value as 1 | 2 | 3 | undefined,
      majorVessels: ca.value as 0 | 1 | 2 | 3 | undefined,
      thalassemia: thalRaw as 3 | 6 | 7 | undefined,
    },
  };
}
