import type { AcademicDetails, ReportKind } from "@/types/report";

const fields = [
  ["projectTitle", "Project title", 300],
  ["collegeName", "College", 200],
  ["university", "University", 200],
  ["department", "Department", 160],
  ["degree", "Degree", 120],
  ["academicYear", "Academic year", 40],
  ["specialization", "Specialization", 160],
  ["teamName", "Team name", 100],
  ["submissionDate", "Submission date", 80],
  ["place", "Place", 80],
] as const;

const roles = [
  ["guide", "Guide"], ["coGuide", "Co-guide"], ["hod", "Department head"], ["principal", "Principal"],
] as const;

export function AcademicFields({ academic, kind, onChange }: {
  academic: AcademicDetails;
  kind: ReportKind;
  onChange: (changes: Partial<AcademicDetails>) => void;
}) {
  const internship = kind === "internship";
  const title = internship ? "Internship title" : kind === "seminar" ? "Seminar title" : "Project title";
  const facultyRoles = internship ? [["guide", "Faculty coordinator"]] as const
    : kind === "seminar" ? [["guide", "Faculty guide"], ["hod", "Department head"]] as const : roles;

  return (
    <>
      <div className="fields">
        {fields.filter(([key]) => kind === "academic" || key !== "teamName").map(([key, label, maxLength]) => (
          <label key={key}>{key === "projectTitle" ? title : label}
            <input value={academic[key] ?? ""} maxLength={maxLength} onChange={(event) => onChange({ [key]: event.target.value })} />
          </label>
        ))}
        {internship && ([
          ["organization", "Company or organization", 200],
          ["internshipDuration", "Internship duration", 100],
          ["industryMentor", "Industry mentor", 120],
        ] as const).map(([key, label, maxLength]) => (
          <label key={key}>{label}
            <input value={academic[key] ?? ""} maxLength={maxLength} onChange={(event) => onChange({ [key]: event.target.value })} />
          </label>
        ))}
        {kind === "academic" && <label>Report type
          <select value={academic.reportType} onChange={(event) => onChange({ reportType: event.target.value as AcademicDetails["reportType"] })}>
            <option value="major_project">Major project</option>
            <option value="minor_project">Minor project</option>
            <option value="internship">Internship</option>
            <option value="seminar">Seminar</option>
            <option value="custom">Custom</option>
          </select>
        </label>}
        {kind === "academic" && academic.reportType === "custom" && (
          <label>Custom report type
            <input maxLength={80} value={academic.customReportTypeLabel ?? ""} onChange={(event) => onChange({ customReportTypeLabel: event.target.value })} />
          </label>
        )}
      </div>
      <h3>{kind === "academic" ? "Team members" : "Students"}</h3>
      {academic.students.map((student, index) => (
        <div className="member-row" key={student.id}>
          <label>Student {index + 1} name
            <input maxLength={120} value={student.name} onChange={(event) => onChange({
              students: academic.students.map((item) => item.id === student.id ? { ...item, name: event.target.value } : item),
            })} />
          </label>
          <label>Roll number
            <input maxLength={40} value={student.rollNumber} onChange={(event) => onChange({
              students: academic.students.map((item) => item.id === student.id ? { ...item, rollNumber: event.target.value } : item),
            })} />
          </label>
          <button type="button" disabled={academic.students.length <= 1} aria-label={`Remove student ${index + 1}`} onClick={() => onChange({
            students: academic.students.filter((item) => item.id !== student.id),
          })}>Remove</button>
        </div>
      ))}
      <button type="button" disabled={academic.students.length >= 12} onClick={() => onChange({
        students: [...academic.students, { id: crypto.randomUUID(), name: "", rollNumber: "" }],
      })}>Add student</button>
      <h3>Faculty</h3>
      {facultyRoles.map(([key, label]) => {
        const faculty = academic[key];
        return (
          <fieldset key={key}>
            <legend>{label}</legend>
            {faculty ? (
              <div className="member-row">
                <label>Name<input value={faculty.name} maxLength={120} onChange={(event) => onChange({ [key]: { ...faculty, name: event.target.value } })} /></label>
                <label>Designation<input value={faculty.designation} maxLength={120} onChange={(event) => onChange({ [key]: { ...faculty, designation: event.target.value } })} /></label>
                <button type="button" aria-label={`Remove ${label.toLowerCase()}`} onClick={() => onChange({ [key]: undefined })}>Remove</button>
              </div>
            ) : <button type="button" onClick={() => onChange({ [key]: { name: "", designation: "" } })}>Add {label.toLowerCase()}</button>}
          </fieldset>
        );
      })}
    </>
  );
}
