type FileUploadProps = {
  title: string;
  description: string;
};

export const FileUpload = ({ title, description }: FileUploadProps) => (
  <div className="file-dropzone">
    <strong>{title}</strong>
    <span className="muted">{description}</span>
    <span className="badge">S3</span>
  </div>
);
